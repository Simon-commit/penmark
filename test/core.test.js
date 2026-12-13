const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/core.js');
const F = require('../src/fetch.js');
const live = require('./fixture-live.json');

const is = (ibi, s) => ({ ty: 'is', ibi, s });
const ds = (si, ei) => ({ ty: 'ds', si, ei });
const mlti = (...mts) => ({ ty: 'mlti', mts });
const entry = (cmd, t, user = 'a') => [cmd, t, user, 0, 's'];

test('real Google Docs history rebuilds the exact final text', () => {
  const parsed = P.parseChangelog(live.changelog);
  assert.equal(P.cleanText(parsed.doc.text), live.expectedText);
});

test('real history: the clipboard paste is found, typing is not', () => {
  const parsed = P.parseChangelog(live.changelog);
  const r = P.analyze(parsed);
  assert.equal(r.pastes.length, 1);
  assert.equal(r.pastes[0].len, 181);
  assert.ok(r.pastes[0].text.startsWith(' Photosynthesis'));
  assert.ok(r.finalPasteShare > 0.7 && r.finalPasteShare < 0.8);
  assert.equal(r.flags[0].level, 'high');
});

test('deletes are inclusive and 1-based', () => {
  const p = P.parseChangelog([entry(is(1, 'abcdef'), 1), entry(ds(2, 3), 2)]);
  assert.equal(p.doc.text, 'adef');
  assert.equal(p.events[1].text, 'bc');
});

test('undoing a big delete is a restore, not a paste', () => {
  const para = 'This is a long sentence that I typed myself and then deleted.';
  const log = [];
  let t = 0;
  for (let i = 0; i < para.length; i += 3) log.push(entry(is(i + 1, para.slice(i, i + 3)), t += 300));
  log.push(entry(ds(1, para.length), t += 1000));
  log.push(entry(is(1, para), t += 1000));
  const r = P.analyze(P.parseChangelog(log));
  assert.equal(r.pastes.length, 0);
  assert.equal(r.finalPasteShare, 0);
});

test('duplicating text already in the doc is internal, not a paste', () => {
  const s = 'A sentence that already exists in this document.';
  const p = P.parseChangelog([entry(is(1, s), 1), entry(is(s.length + 1, ' ' + s), 2)]);
  assert.equal(p.events[0].source, 'paste'); // the first one did come from outside
  assert.equal(p.events[1].source, 'internal');
});

test('revert rebuilds the doc from its snapshot', () => {
  const p = P.parseChangelog([
    entry(is(1, 'version one'), 1),
    entry(is(12, ' plus more'), 2),
    entry({ ty: 'rvrt', snapshot: [is(1, 'version one')] }, 3),
    entry(is(12, '!'), 4)
  ]);
  assert.equal(p.doc.text, 'version one!');
  assert.equal(p.events.find(e => e.kind === 'ins' && e.t === 3).source, 'revert');
});

test('stateAt matches a full replay at every step', () => {
  const log = [];
  let t = 0, len = 0;
  const rnd = (() => { let x = 42; return () => (x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31; })();
  for (let i = 0; i < 3000; i++) {
    if (len > 5 && rnd() < 0.25) {
      const a = 1 + Math.floor(rnd() * (len - 1)), b = Math.min(len, a + Math.floor(rnd() * 4));
      log.push(entry(ds(a, b), t += 200)); len -= b - a + 1;
    } else {
      const pos = 1 + Math.floor(rnd() * (len + 1)), s = 'xyz'.slice(0, 1 + Math.floor(rnd() * 3));
      log.push(entry(is(pos, s), t += 200)); len += s.length;
    }
  }
  const parsed = P.parseChangelog(log, { checkpointEvery: 100 });
  assert.equal(parsed.doc.text.length, len);
  const doc = new P.Doc();
  for (let i = 0; i < parsed.events.length; i++) {
    if (i % 137 === 0) assert.equal(P.stateAt(parsed, i).text, doc.text, `step ${i}`);
    P.applyEvent(doc, parsed.events[i]);
  }
  assert.equal(P.stateAt(parsed, parsed.events.length).text, parsed.doc.text);
});

// A typical human draft: bursts of typing, pauses, going back to fix things.
function humanDraft() {
  const words = 'the quick brown fox jumps over a lazy dog while students write essays about many topics'.split(' ');
  const log = []; let t = 0, len = 0, x = 7;
  const r = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 700; i++) {
    const w = words[Math.floor(r() * words.length)] + ' ';
    if (r() < 0.15 && len > 40) {
      const pos = 1 + Math.floor(r() * (len - 10));
      log.push(entry(ds(pos, pos + 2), t += 400 + r() * 3000)); len -= 3;
      log.push(entry(is(pos, w), t += 300 + r() * 2000)); len += w.length;
    } else {
      log.push(entry(is(len + 1, w), t += 150 + r() * (r() < 0.1 ? 8000 : 1500))); len += w.length;
    }
  }
  return log;
}

// Text copied from another screen by an auto-typer: in order, no fixes, metronome rhythm.
function autoTyped() {
  const text = 'Climate change is one of the most pressing problems of our time and it affects every country. '.repeat(18);
  const log = []; let t = 0;
  for (let i = 0; i < text.length; i += 4) log.push(entry(is(i + 1, text.slice(i, i + 4)), t += 500 + (i % 3) * 5));
  return log;
}

test('a normal human draft raises no high flags', () => {
  const r = P.analyze(P.parseChangelog(humanDraft()));
  assert.equal(r.flags.filter(f => f.level === 'high').length, 0, JSON.stringify(r.flags));
  assert.ok(r.revisionRatio > 0.03);
});

test('an auto-typed text is flagged for order and rhythm', () => {
  const r = P.analyze(P.parseChangelog(autoTyped()));
  const titles = r.flags.map(f => f.title).join(' | ');
  assert.match(titles, /almost no corrections/);
  assert.match(titles, /even typing rhythm/);
  assert.equal(r.pastes.length, 0);
});

test('two authors are reported', () => {
  const r = P.analyze(P.parseChangelog([entry(is(1, 'hi'), 1, 'a'), entry(is(3, ' there'), 2, 'b')]));
  assert.deepEqual(Object.keys(r.authors).sort(), ['a', 'b']);
  assert.ok(r.flags.some(f => f.level === 'info'));
});

test('sessions split on long pauses and active time ignores the pause', () => {
  const r = P.analyze(P.parseChangelog([
    entry(is(1, 'a'), 0), entry(is(2, 'b'), 60e3),
    entry(is(3, 'c'), 60e3 + 3 * 3600e3), entry(is(4, 'd'), 120e3 + 3 * 3600e3)
  ]));
  assert.equal(r.sessions.length, 2);
  assert.equal(r.activeMs, 120e3);
});

test('fetch helpers: doc id, account path, token, response prefix', () => {
  assert.equal(F.docIdFromUrl('/document/d/1J93O-Kbm_aOO/edit'), '1J93O-Kbm_aOO');
  assert.equal(F.docIdFromUrl('/document/u/1/d/abc123/edit'), 'abc123');
  assert.equal(F.basePath('/document/u/1/d/abc123/edit', 'abc123'), '/document/u/1/d/abc123');
  assert.equal(F.basePath('/document/d/abc123/edit', 'abc123'), '/document/d/abc123');
  assert.equal(F.findToken('x={"info_params":{"includes_info_params":true,"token":"AMtJHwlnXYZ"}}'), 'AMtJHwlnXYZ');
  assert.deepEqual(F.parseJsonResponse(")]}'\n{\"a\":1}"), { a: 1 });
});

test('downloadable report contains stats, flags, the paste and marked final text', () => {
  require('../src/ui.js');
  const ui = globalThis.Penmark.ui;
  const parsed = P.parseChangelog(live.changelog);
  const res = P.analyze(parsed);
  const html = ui.buildReport({ title: 'Essay <draft>' }, parsed, res, { u1: { name: 'Simon' } });
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /Essay &lt;draft&gt;/);            // title is escaped
  assert.match(html, /76% of the final text was pasted in/);
  assert.match(html, /<span class="p"> Photosynthesis is the process/);
  assert.match(html, /Simon<\/span><span>61 typed · 181 pasted · 5 deleted/);
  assert.ok(!/<script/i.test(html));
});

test('chunked text model matches a plain string over 20,000 random edits', () => {
  const doc = new P.Doc();
  let ref = '', refO = [];
  let x = 99; const r = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {
    if (ref.length > 10 && r() < 0.35) {
      const pos = Math.floor(r() * ref.length), len = 1 + Math.floor(r() * (r() < 0.05 ? 5000 : 6));
      const got = doc.remove(pos, len);
      assert.equal(got, ref.slice(pos, pos + len));
      ref = ref.slice(0, pos) + ref.slice(pos + len); refO.splice(pos, len);
    } else {
      const pos = Math.floor(r() * (ref.length + 1)), s = 'abcdefgh'.repeat(r() < 0.03 ? 400 : 1).slice(0, 1 + Math.floor(r() * 3000));
      doc.insert(pos, s, i);
      ref = ref.slice(0, pos) + s + ref.slice(pos); refO = refO.slice(0, pos).concat(new Array(s.length).fill(i), refO.slice(pos));
    }
    if (i % 997 === 0) { assert.equal(doc.text, ref); assert.equal(doc.length, ref.length); }
  }
  assert.equal(doc.text, ref);
  assert.deepEqual(doc.origin, refO);
  const copy = P.Doc.from(doc.snapshot());
  copy.insert(5, 'Z', -1); ref = ref.slice(0, 5) + 'Z' + ref.slice(5);
  assert.equal(copy.text, ref);
});

test('a slow-saving burst of typing is not mistaken for a paste', () => {
  const p = P.parseChangelog([
    entry(is(1, 'I think the'), 0),
    entry(is(12, ' main reason the war started was economic'), 2500) // 42 chars in 2.5 s = 17/s
  ]);
  assert.equal(p.events[1].source, 'typed');
});

test('a quick big insert right after typing is still a paste', () => {
  const p = P.parseChangelog([
    entry(is(1, 'I think the'), 0),
    entry(is(12, ' main reason the war started was economic pressure on the empire'), 400)
  ]);
  assert.equal(p.events[1].source, 'paste');
});

test('a big insert after a long pause is a paste even where typing ended', () => {
  const p = P.parseChangelog([entry(is(1, 'Intro.'), 0), entry(is(7, ' Then a long paragraph that arrives all at once.'), 60e3)]);
  assert.equal(p.events[1].source, 'paste');
});

test('pastes report how much survived, and reworded pastes are flagged', () => {
  const pasted = 'The industrial revolution transformed manufacturing, transport and society across Europe and North America, ' +
    'beginning in Britain in the late eighteenth century and spreading over the following decades.';
  const log = [entry(is(1, 'My essay. '), 0), entry(is(11, pasted), 5000)];
  // reword: delete about half of the pasted text in a few chunks and retype a little
  let t = 6000;
  log.push(entry(ds(11, 60), t += 3000));
  log.push(entry(is(11, 'Factories changed'), t += 3000));
  log.push(entry(ds(40, 90), t += 3000));
  const r = P.analyze(P.parseChangelog(log));
  assert.equal(r.pastes.length, 1);
  assert.ok(r.pastes[0].keptShare > 0.3 && r.pastes[0].keptShare < 0.7, String(r.pastes[0].keptShare));
  assert.ok(r.flags.some(f => /reworded/.test(f.title)), JSON.stringify(r.flags));
  assert.ok(r.flags.every(f => f.jump === undefined || typeof f.jump === 'number'));
});

test('replay clock shortens long pauses and finds events by time', () => {
  const p = P.parseChangelog([entry(is(1, 'a'), 0), entry(is(2, 'b'), 500), entry(is(3, 'c'), 3600e3), entry(is(4, 'd'), 3600e3 + 200)]);
  const times = P.replayTimes(p, 1500);
  assert.deepEqual(times, [0, 500, 2000, 2200]);
  assert.equal(P.indexAtTime(times, 0), 1);
  assert.equal(P.indexAtTime(times, 1999), 2);
  assert.equal(P.indexAtTime(times, 5000), 4);
  const b = P.activityBuckets(p, 10, times);
  assert.equal(b.length, 10);
  assert.equal(b.reduce((s, x) => s + x.typed, 0), 4);
});

test('sessions count typing, deleting and pastes', () => {
  const r = P.analyze(P.parseChangelog(live.changelog));
  assert.equal(r.sessions.length, 1);
  const s = r.sessions[0];
  assert.equal(s.pastes, 1); assert.equal(s.pasted, 181); assert.equal(s.deleted, 5);
  assert.ok(r.score >= 3);
});

test('doc links are pulled out of any pasted text, without duplicates', () => {
  const ui = require('../src/ui.js');
  const a = '1J93O-KbmaOOXuk0kAHyypXU_mnBr8ErLHIcnYpSHHv0', b = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdEF';
  const text = `Ann: https://docs.google.com/document/d/${a}/edit?usp=sharing\n` +
    `Ben https://docs.google.com/document/u/1/d/${b}/edit#heading=h.1, again ${a}\n` +
    'not a doc: https://docs.google.com/spreadsheets/d/xyz/edit and a short id abc123';
  assert.deepEqual(ui.extractDocIds(text), [a, b]);
});

test('doc titles are read from the page in several languages', () => {
  assert.equal(F.titleFromHtml('<title>Essay &amp; notes - Google Docs</title>'), 'Essay & notes');
  assert.equal(F.titleFromHtml('<title>Opgave - Google Dokumenter</title>'), 'Opgave');
});

const demo = require('./demo/demo-docs.json');
test('realistic honest essay: rebuilds exactly and raises no flags', () => {
  const d = demo.DEMOhonest00000000000000000000001;
  const parsed = P.parseChangelog(d.changelog);
  assert.equal(P.cleanText(parsed.doc.text), d.expectedText);
  const r = P.analyze(parsed);
  assert.deepEqual(r.flags.map(f => f.title), []);
  assert.equal(r.sessions.length, 2);
});

test('realistic pasted essay: paste share and rewording are both found', () => {
  const d = demo.DEMOpasted00000000000000000000002;
  const parsed = P.parseChangelog(d.changelog);
  assert.equal(P.cleanText(parsed.doc.text), d.expectedText);
  const titles = P.analyze(parsed).flags.map(f => f.title).join(' | ');
  assert.match(titles, /of the final text was pasted in/);
  assert.match(titles, /reworded/);
});

test('proof of authorship: honest summary, findings, fingerprint and doc link', async () => {
  const ui = require('../src/ui.js');
  const d = demo.DEMOhonest00000000000000000000001;
  const parsed = P.parseChangelog(d.changelog);
  const res = P.analyze(parsed);
  const hash = await ui.fingerprint(parsed.doc.text);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(hash, require('crypto').createHash('sha256').update(d.expectedText).digest('hex'));
  const html = ui.buildCertificate({ title: d.title, docId: 'DOC123' }, parsed, res, { u1: { name: 'Maja Jensen' } }, hash);
  assert.match(html, /Maja Jensen wrote this document over 2 sessions/);
  const m = /(\d+)% of the final text was typed in the document and (\d+)% was pasted from elsewhere\./.exec(html);
  assert.ok(m, 'summary sentence present');
  assert.equal(+m[1] + +m[2], 100);
  assert.equal(+m[2], Math.round(res.finalPasteShare * 100));
  assert.match(html, /Nothing unusual/);
  assert.match(html, /https:\/\/docs\.google\.com\/document\/d\/DOC123\/edit/);
  assert.ok(html.includes(hash));
  assert.match(html, /<svg[^>]+aria-label="Writing activity in each session"/);
  // a pasted essay's certificate must still show its findings
  const p2 = P.parseChangelog(demo.DEMOpasted00000000000000000000002.changelog);
  const html2 = ui.buildCertificate({ title: 'x', docId: 'y' }, p2, P.analyze(p2), {}, null);
  assert.match(html2, /reworded/);
  assert.match(html2, /of the final text was pasted in/);
});

test('printed report and proof stay light even though the panel has a dark theme', async () => {
  const ui = require('../src/ui.js');
  const parsed = P.parseChangelog(live.changelog);
  const res = P.analyze(parsed);
  for (const html of [ui.buildReport({ title: 't' }, parsed, res, {}), ui.buildCertificate({ title: 't', docId: 'd' }, parsed, res, {}, null)]) {
    assert.ok(!/prefers-color-scheme/.test(html), 'no dark media query in printed documents');
    assert.match(html, /--paper: #ffffff/);
  }
});
