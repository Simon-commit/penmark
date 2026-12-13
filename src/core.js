/*
 * Penmark core: turns a Google Docs changelog into a list of edits,
 * rebuilds the text, and works out writing-process statistics.
 * No browser APIs here, so the same file runs in Node for tests.
 */
(function (root) {
  'use strict';

  const DEFAULTS = {
    pasteMinChars: 30,        // one change this big may be a paste
    typedBatchMaxChars: 120,  // ...unless it is a burst of fast typing this size or smaller
    typedBatchMaxGapMs: 3000, //    that continues the previous typing within this time
    maxTypingCps: 25,         //    at a speed a person can type (characters per second)
    sessionGapMs: 20 * 60e3,  // a pause longer than this starts a new session
    activeGapMs: 2 * 60e3,    // pauses up to this long count as active time
    replayGapCapMs: 1500,     // in replay, longer pauses are shortened to this
    checkpointEvery: 400,     // replay keyframe spacing
    restoreWindowMs: 10 * 60e3
  };

  // ---------- text model ----------
  // The text is kept in chunks so an edit only copies one small chunk, not the
  // whole document. origin[i] is the id of the edit that wrote character i.
  const CHUNK_MAX = 2048;

  class Doc {
    constructor() { this.reset(); }
    reset() { this.chunks = [{ s: '', o: [] }]; this.length = 0; this._text = ''; this._origin = []; this._dirty = false; }

    static from(snap) {
      const d = new Doc();
      d.chunks = [];
      for (let i = 0; i < snap.text.length || i === 0; i += CHUNK_MAX) {
        d.chunks.push({ s: snap.text.slice(i, i + CHUNK_MAX), o: snap.origin.slice(i, i + CHUNK_MAX) });
        if (!snap.text.length) break;
      }
      d.length = snap.text.length;
      d._text = snap.text; d._origin = snap.origin.slice(); d._dirty = false;
      return d;
    }

    get text() { this._flush(); return this._text; }
    get origin() { this._flush(); return this._origin; }
    _flush() {
      if (!this._dirty) return;
      const o = new Array(this.length);
      let k = 0;
      for (const c of this.chunks) for (let i = 0; i < c.o.length; i++) o[k++] = c.o[i];
      this._text = this.chunks.map(c => c.s).join('');
      this._origin = o; this._dirty = false;
    }

    _locate(pos) {
      let i = 0;
      for (; i < this.chunks.length - 1; i++) {
        const n = this.chunks[i].s.length;
        if (pos <= n) break;
        pos -= n;
      }
      return [i, Math.min(pos, this.chunks[i].s.length)];
    }

    insert(pos, s, originId) {
      pos = Math.max(0, Math.min(pos, this.length));
      const [ci, off] = this._locate(pos);
      const c = this.chunks[ci];
      c.s = c.s.slice(0, off) + s + c.s.slice(off);
      const add = new Array(s.length).fill(originId);
      c.o = c.o.slice(0, off).concat(add, c.o.slice(off));
      this.length += s.length;
      if (c.s.length > CHUNK_MAX) {
        const parts = [];
        for (let i = 0; i < c.s.length; i += CHUNK_MAX / 2) parts.push({ s: c.s.slice(i, i + CHUNK_MAX / 2), o: c.o.slice(i, i + CHUNK_MAX / 2) });
        this.chunks.splice(ci, 1, ...parts);
      }
      this._dirty = true;
    }

    remove(pos, len) {
      if (pos < 0) { len += pos; pos = 0; }
      len = Math.max(0, Math.min(len, this.length - pos));
      if (!len) return '';
      let [ci, off] = this._locate(pos);
      let removed = '', left = len;
      while (left > 0 && ci < this.chunks.length) {
        const c = this.chunks[ci];
        if (off >= c.s.length) { ci++; off = 0; continue; }
        const take = Math.min(left, c.s.length - off);
        removed += c.s.slice(off, off + take);
        c.s = c.s.slice(0, off) + c.s.slice(off + take);
        c.o.splice(off, take);
        left -= take;
        if (!c.s.length && this.chunks.length > 1) this.chunks.splice(ci, 1);
        else { ci++; }
        off = 0;
      }
      this.length -= removed.length;
      this._dirty = true;
      return removed;
    }

    snapshot() { return { text: this.text, origin: this.origin.slice() }; }
  }

  // Flatten one Docs command (which may be a "multi" command) into simple ops.
  function flattenCommand(cmd, out) {
    if (!cmd || typeof cmd !== 'object') return out;
    switch (cmd.ty) {
      case 'mlti':
        (cmd.mts || []).forEach(c => flattenCommand(c, out));
        break;
      case 'is':   // insert string; ibi = 1-based index to insert before
        if (typeof cmd.s === 'string' && cmd.s.length) out.push({ op: 'ins', pos: cmd.ibi - 1, s: cmd.s });
        break;
      case 'ds':   // delete span; si..ei inclusive, 1-based
        out.push({ op: 'del', pos: cmd.si - 1, len: cmd.ei - cmd.si + 1 });
        break;
      case 'rvrt': // revert to an older version: snapshot rebuilds the doc
        out.push({ op: 'reset' });
        (cmd.snapshot || []).forEach(c => flattenCommand(c, out));
        break;
      default:
        // styles, entities, comments etc. do not change the text
        break;
    }
    return out;
  }

  /**
   * changelog entries look like [command, timeMs, userId, revision, sessionId, ...].
   * Returns { events, doc, checkpoints }.
   */
  function parseChangelog(changelog, options) {
    const opt = Object.assign({}, DEFAULTS, options || {});
    const doc = new Doc();
    const events = [];
    const checkpoints = [{ index: 0, text: '', origin: [] }];
    const recentDeletes = [];
    let inRevert = false;
    let lastTyped = null; // previous typed insert, to recognise bursts of fast typing

    for (const entry of changelog || []) {
      if (!Array.isArray(entry)) continue;
      const [cmd, t, user, rev, session] = entry;
      const ops = flattenCommand(cmd, []);
      for (const o of ops) {
        const id = events.length;
        if (o.op === 'reset') {
          doc.reset();
          inRevert = true;
          lastTyped = null;
          events.push({ id, kind: 'reset', t, user, rev, session });
        } else if (o.op === 'ins') {
          const len = o.s.length;
          const ev = { id, kind: 'ins', t, user, rev, session, pos: o.pos, len, text: o.s, atEnd: o.pos >= doc.length - 2 };
          if (inRevert) ev.source = 'revert';
          else if (len < opt.pasteMinChars) ev.source = 'typed';
          else if (isTypingBurst(ev, lastTyped, opt)) ev.source = 'typed';
          else ev.source = classifyLargeInsert(o.s, t, doc, recentDeletes, opt);
          doc.insert(o.pos, o.s, id);
          events.push(ev);
          if (ev.source === 'typed') lastTyped = ev;
        } else if (o.op === 'del') {
          const removed = doc.remove(o.pos, o.len);
          if (removed.length >= opt.pasteMinChars) {
            recentDeletes.push({ t, text: removed });
            if (recentDeletes.length > 50) recentDeletes.shift();
          }
          // keep the typing-burst check working when someone fixes a typo mid-word
          if (lastTyped && o.pos < lastTyped.pos + lastTyped.len) lastTyped = Object.assign({}, lastTyped, { len: Math.max(0, o.pos - lastTyped.pos) });
          events.push({ id, kind: 'del', t, user, rev, session, pos: o.pos, len: removed.length, text: removed });
        }
        if (events.length % opt.checkpointEvery === 0) {
          checkpoints.push(Object.assign({ index: events.length }, doc.snapshot()));
        }
      }
      // the revert snapshot is a single changelog entry; normal editing resumes after it
      inRevert = false;
    }
    return { events, doc, checkpoints };
  }

  // When Google Docs saves slowly, several seconds of typing can arrive as one
  // insert. That is typing, not a paste, if it continues right where the last
  // typing ended and is no faster than a person can type.
  function isTypingBurst(ev, prev, opt) {
    if (!prev || prev.user !== ev.user || ev.len > opt.typedBatchMaxChars) return false;
    if (ev.pos !== prev.pos + prev.len) return false;
    const gap = ev.t - prev.t;
    if (gap <= 0 || gap > opt.typedBatchMaxGapMs) return false;
    return ev.len / (gap / 1000) <= opt.maxTypingCps;
  }

  function norm(s) { return s.replace(/[\u0000-\u001f\s]+/g, ' ').trim(); }

  function classifyLargeInsert(s, t, doc, recentDeletes, opt) {
    const n = norm(s);
    // undo of a delete, or cut-and-paste inside the doc
    for (let i = recentDeletes.length - 1; i >= 0; i--) {
      const d = recentDeletes[i];
      if (norm(d.text) === n && t - d.t <= opt.restoreWindowMs) return 'restore';
    }
    // copied from elsewhere in the same document
    if (n.length && norm(doc.text).includes(n)) return 'internal';
    return 'paste';
  }

  // Text the reader should see: drop Docs control characters except newlines/tabs.
  function cleanText(s) {
    return s.replace(/[\u0000-\u0008\u000b-\u001f]/g, m => (m === '\u000b' ? '\n' : ''));
  }

  // State of the doc just before events[index] is applied.
  function stateAt(parsed, index) {
    const { events, checkpoints } = parsed;
    let cp = checkpoints[0];
    for (const c of checkpoints) { if (c.index <= index) cp = c; else break; }
    const doc = Doc.from(cp);
    for (let i = cp.index; i < index && i < events.length; i++) applyEvent(doc, events[i]);
    return doc;
  }

  function applyEvent(doc, ev) {
    if (ev.kind === 'ins') doc.insert(ev.pos, ev.text, ev.id);
    else if (ev.kind === 'del') doc.remove(ev.pos, ev.len);
    else if (ev.kind === 'reset') doc.reset();
  }

  // Replay clock: real time with long pauses shortened, so playback never stalls.
  function replayTimes(parsed, capMs) {
    const cap = capMs || DEFAULTS.replayGapCapMs;
    const ev = parsed.events, out = new Array(ev.length);
    let acc = 0;
    for (let i = 0; i < ev.length; i++) {
      if (i > 0) acc += Math.max(0, Math.min(cap, ev[i].t - ev[i - 1].t));
      out[i] = acc;
    }
    return out;
  }

  // Index of the first event whose replay time is greater than ms.
  function indexAtTime(times, ms) {
    let lo = 0, hi = times.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (times[mid] <= ms) lo = mid + 1; else hi = mid; }
    return lo;
  }

  function mean(a) { return a.reduce((x, y) => x + y, 0) / (a.length || 1); }
  function stdev(a) { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); }

  /**
   * Writing-process statistics and flags. Flags are evidence for a person
   * to look at, never a verdict.
   */
  function analyze(parsed, options) {
    const opt = Object.assign({}, DEFAULTS, options || {});
    const { events, doc } = parsed;
    const timed = events.filter(e => e.kind !== 'reset');
    const res = {
      eventCount: events.length,
      finalLength: cleanText(doc.text).length,
      sessions: [], activeMs: 0, spanMs: 0,
      authors: {}, pastes: [], flags: [],
      typedChars: 0, deletedChars: 0, pastedChars: 0
    };
    if (!timed.length) return res;

    // how many characters of each edit are still in the final text
    const finalText = doc.text, finalOrigin = doc.origin;
    const surviving = new Map();
    for (let i = 0; i < finalText.length; i++) {
      const c = finalText.charCodeAt(i);
      if (c < 32 && c !== 10) continue;
      surviving.set(finalOrigin[i], (surviving.get(finalOrigin[i]) || 0) + 1);
    }

    // sessions and active time
    let cur = null, prevT = null;
    for (const e of timed) {
      if (cur === null || e.t - prevT > opt.sessionGapMs) {
        cur = { start: e.t, end: e.t, activeMs: 0, firstEvent: e.id, events: 0, typed: 0, deleted: 0, pasted: 0, pastes: 0 };
        res.sessions.push(cur);
      } else {
        const gap = e.t - prevT;
        if (gap <= opt.activeGapMs) cur.activeMs += gap;
      }
      cur.end = e.t; cur.events++;
      if (e.kind === 'del') cur.deleted += e.len;
      else if (e.source === 'typed') cur.typed += e.len;
      else if (e.source === 'paste') { cur.pasted += e.len; cur.pastes++; }
      prevT = e.t;
    }
    res.activeMs = res.sessions.reduce((s, x) => s + x.activeMs, 0);
    res.spanMs = timed[timed.length - 1].t - timed[0].t;

    // authors, chars, pastes
    let typedAtEnd = 0, typedEvents = 0;
    const typedTimes = [];
    for (const e of timed) {
      const a = res.authors[e.user] || (res.authors[e.user] = { typed: 0, deleted: 0, pasted: 0, events: 0 });
      a.events++;
      if (e.kind === 'del') { a.deleted += e.len; res.deletedChars += e.len; continue; }
      if (e.source === 'typed') {
        a.typed += e.len; res.typedChars += e.len;
        typedEvents++; if (e.atEnd) typedAtEnd++;
        typedTimes.push(e.t);
      } else if (e.source === 'paste') {
        a.pasted += e.len; res.pastedChars += e.len;
        const kept = surviving.get(e.id) || 0;
        res.pastes.push({ id: e.id, t: e.t, user: e.user, len: e.len, text: e.text, kept, keptShare: kept / e.len });
      }
    }

    let finalCounted = 0, finalFromPaste = 0;
    for (const [id, n] of surviving) {
      finalCounted += n;
      if (events[id] && events[id].source === 'paste') finalFromPaste += n;
    }
    res.finalPasteShare = finalCounted ? finalFromPaste / finalCounted : 0;
    res.linearity = typedEvents ? typedAtEnd / typedEvents : 0;
    res.revisionRatio = (res.typedChars + res.pastedChars) ? res.deletedChars / (res.typedChars + res.pastedChars) : 0;
    res.charsPerActiveMin = res.activeMs ? res.typedChars / (res.activeMs / 60e3) : 0;

    // rhythm: spread of gaps between typing bursts (short gaps only)
    const gaps = [];
    for (let i = 1; i < typedTimes.length; i++) {
      const g = typedTimes[i] - typedTimes[i - 1];
      if (g > 0 && g < 10e3) gaps.push(g);
    }
    res.rhythmSamples = gaps.length;
    res.rhythmCV = gaps.length ? stdev(gaps) / mean(gaps) : null;

    // ---------- flags ----------
    const F = (level, title, detail, jump) => res.flags.push({ level, title, detail, jump });
    const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    const pct = x => Math.round(x * 100) + '%';
    const mins = ms => Math.round(ms / 60e3);
    const biggest = res.pastes.slice().sort((a, b) => b.kept - a.kept)[0];

    if (res.finalPasteShare >= 0.2) {
      F('high', `${pct(res.finalPasteShare)} of the final text was pasted in`,
        `${n(res.pastes.length, 'paste', 'pastes')} from outside the document, ${res.pastedChars} characters in total.`, biggest && biggest.id);
    } else if (res.pastes.some(p => p.kept >= 200)) {
      const big = res.pastes.filter(p => p.kept >= 200);
      F('medium', `${n(big.length, 'large paste', 'large pastes')} from outside the document`,
        `They make up ${pct(res.finalPasteShare)} of the final text. Check whether they are quotes or sources.`, big[0].id);
    }
    const reworded = res.pastes.filter(p => p.len >= 150 && p.keptShare > 0.1 && p.keptShare < 0.85);
    if (reworded.length) {
      F('medium', reworded.length === 1 ? 'A paste was reworded afterwards' : `${reworded.length} pastes were reworded afterwards`,
        `Text was pasted in and then partly rewritten (${reworded.map(p => pct(p.keptShare) + ' kept').join(', ')}). ` +
        'This can be normal note-taking, but it is also how copied or AI-written text gets disguised.', reworded[0].id);
    }
    // Only on longer texts: a short, carefully typed answer can look like this honestly.
    if (res.typedChars >= 1500 && res.linearity >= 0.98 && res.revisionRatio < 0.02) {
      F('high', 'Typed start to finish with almost no corrections',
        `${pct(res.linearity)} of typing happened at the end of the text and only ${pct(res.revisionRatio)} was deleted. ` +
        'Drafting usually involves going back and changing things; this pattern fits copying from another screen or an auto-typer.');
    }
    if (res.rhythmSamples >= 100 && res.rhythmCV !== null && res.rhythmCV < 0.3) {
      F('medium', 'Unusually even typing rhythm',
        `The pauses between keystroke bursts barely vary (variation ${res.rhythmCV.toFixed(2)}). People speed up and slow down; scripts do not.`);
    }
    if (res.typedChars >= 500 && res.charsPerActiveMin > 500) {
      F('medium', 'Very fast typing',
        `About ${Math.round(res.charsPerActiveMin / 5)} words per minute while active.`);
    }
    if (res.finalLength >= 3000 && res.activeMs < 15 * 60e3) {
      F('medium', 'Long text written in a short time',
        `${res.finalLength} characters in about ${mins(res.activeMs)} active minutes.`);
    }
    const authorIds = Object.keys(res.authors);
    if (authorIds.length > 1) {
      F('info', `${authorIds.length} people edited this document`, 'See the per-person breakdown.');
    }
    res.score = res.flags.reduce((s, f) => s + (f.level === 'high' ? 3 : f.level === 'medium' ? 1 : 0), 0);
    return res;
  }

  // Activity over replay time, for the chart under the replay.
  function activityBuckets(parsed, n, times) {
    const ev = parsed.events, out = [];
    times = times || replayTimes(parsed);
    const total = ev.length ? times[ev.length - 1] : 0;
    const size = Math.max(1, total / n);
    for (let b = 0; b < n; b++) out.push({ start: b * size, typed: 0, pasted: 0, deleted: 0, firstEvent: null });
    for (let i = 0; i < ev.length; i++) {
      const b = Math.min(n - 1, Math.floor(times[i] / size));
      const e = ev[i], bk = out[b];
      if (bk.firstEvent === null) bk.firstEvent = i;
      if (e.kind === 'del') bk.deleted += e.len;
      else if (e.kind === 'ins') { if (e.source === 'paste') bk.pasted += e.len; else bk.typed += e.len; }
    }
    return out;
  }

  const api = { DEFAULTS, Doc, flattenCommand, parseChangelog, analyze, stateAt, applyEvent, cleanText, activityBuckets, replayTimes, indexAtTime };
  root.Penmark = Object.assign(root.Penmark || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
