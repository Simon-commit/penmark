/*
 * Builds realistic Google Docs changelogs for demos, store screenshots and tests.
 * A small simulator "writes" each essay the way a student would: bursts of typing,
 * typos fixed with backspace, words swapped, a sentence added later, breaks between
 * sessions. It checks that the final text is exactly the intended essay.
 */
const fs = require('fs');
const path = require('path');

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + rnd() * (b - a);

class Sim {
  constructor(user, start) { this.text = ''; this.t = start; this.user = user; this.log = []; }
  push(cmd, gap) { this.t += Math.round(gap); this.log.push([cmd, this.t, this.user, this.log.length + 1, 's' + this.user]); }
  insert(pos, s, gap) { this.text = this.text.slice(0, pos) + s + this.text.slice(pos); this.push({ ty: 'is', ibi: pos + 1, s }, gap); }
  remove(pos, len, gap) { this.text = this.text.slice(0, pos) + this.text.slice(pos + len); this.push({ ty: 'ds', si: pos + 1, ei: pos + len }, gap); }
  // type text at pos in small bursts, with the odd typo fixed straight away
  type(pos, s, { typos = 0.05, wpm = 38 } = {}) {
    const msPerChar = 60000 / (wpm * 5);
    let i = 0;
    while (i < s.length) {
      if (rnd() < typos && /[a-z]/.test(s[i])) {
        const wrong = 'etaoinsrh'[Math.floor(rnd() * 9)];
        this.insert(pos + i, wrong, between(0.6, 1.4) * msPerChar);
        this.remove(pos + i, 1, between(250, 700));
      }
      const n = Math.min(s.length - i, 2 + Math.floor(rnd() * 5));
      const chunk = s.slice(i, i + n);
      const thinking = /[.,]/.test(chunk) ? between(800, 4000) : rnd() < 0.05 ? between(2000, 9000) : 0;
      this.insert(pos + i, chunk, n * msPerChar * between(0.7, 1.5) + thinking);
      i += n;
    }
    return pos + s.length;
  }
  typeAtEnd(s, o) { return this.type(this.text.length, s, o); }
  // write a word, think better of it, delete it and write the final word
  swapWord(wrongWord, finalText, o) {
    const p = this.text.length;
    this.type(p, wrongWord, { typos: 0 });
    for (let k = 0; k < wrongWord.length; k++) this.remove(this.text.length - 1, 1, between(60, 140));
    this.typeAtEnd(finalText, o);
  }
  // paste text and then rewrite it word by word until it reads `target`
  pasteAndRework(source, target) {
    const at = this.text.length;
    this.insert(at, source, between(3000, 8000));
    const a = source.split(/(\s+)/), b = target.split(/(\s+)/);
    // longest common subsequence on words; edit from the end so earlier positions stay valid
    const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const ops = []; let i = 0, j = 0, offA = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) { offA += a[i].length; i++; j++; }
      else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { ops.push({ k: 'ins', at: offA, s: b[j] }); j++; }
      else { ops.push({ k: 'del', at: offA, len: a[i].length }); offA += a[i].length; i++; }
    }
    // merge runs, then apply right to left
    const merged = [];
    for (const o of ops) {
      const last = merged[merged.length - 1];
      if (last && last.k === o.k && o.k === 'del' && last.at + last.len === o.at) last.len += o.len;
      else if (last && last.k === o.k && o.k === 'ins' && last.at === o.at) last.s += o.s;
      else merged.push(Object.assign({}, o));
    }
    for (let q = merged.length - 1; q >= 0; q--) {
      const o = merged[q];
      if (o.k === 'del') this.remove(at + o.at, o.len, between(4000, 15000));
      else this.type(at + o.at, o.s, { typos: 0.01 });
    }
  }
  // write a phrase, reread, delete it and write it differently
  rephrase(first, finalText) {
    this.typeAtEnd(first);
    this.pause(between(3000, 12000));
    this.remove(this.text.length - first.length, first.length, between(300, 900));
    this.typeAtEnd(finalText);
  }
  pause(ms) { this.t += ms; }
}

const P1 = 'Before the printing press, every book in Europe was copied by hand. A single Bible could take a scribe more than a year, which meant that books were rare, expensive and mostly kept in monasteries and universities.';
const P1_LATE = ' Most people never owned one.';
const P2 = 'Around 1450, Johannes Gutenberg combined movable metal type, oil-based ink and a press adapted from wine making. The result was not just faster copying but identical copies, so a reader in Venice and a reader in London could argue about exactly the same words.';
const P3_QUOTE = 'As Elizabeth Eisenstein argued, print made it possible to "preserve" knowledge rather than slowly lose it with every copy.';
const P3 = ' Errors could be corrected in the next edition instead of multiplying, and maps, tables and diagrams stayed accurate.';
const P4 = 'The effects reached far beyond scholars. Pamphlets let Martin Luther spread his ideas across Germany in weeks, and cheaper books helped more ordinary people learn to read. Not every idea that spread was a good one, but the press changed who got to take part in the conversation.';
const P5 = 'In the end, the printing press mattered because it made ideas harder to control and easier to test. That is also why people still compare it to the internet today.';

function honestEssay() {
  const s = new Sim('u1', Date.UTC(2026, 10, 18, 17, 4, 0));
  s.typeAtEnd('The Printing Press and the Spread of Ideas\n', { wpm: 30 });
  s.pause(8000);
  s.typeAtEnd(P1.slice(0, 52));
  s.swapWord('written ', P1.slice(52) + '\n', {});
  s.typeAtEnd(P2.slice(0, 120));
  s.swapWord('meant ', P2.slice(120) + '\n', {});
  // go back and add a sentence to the first paragraph
  s.pause(25000);
  const at = s.text.indexOf('universities.') + 'universities.'.length;
  s.type(at, P1_LATE, {});
  s.pause(5 * 3600e3 + 12 * 60e3); // next session, that evening
  const q = P3_QUOTE.indexOf('"preserve"');
  s.typeAtEnd(P3_QUOTE.slice(0, q));
  s.insert(s.text.length, P3_QUOTE.slice(q), between(4000, 9000)); // the quotation is pasted
  s.typeAtEnd(P3 + '\n');
  s.rephrase('The printing press changed everything for ordinary people in Europe. ', P4.slice(0, 41));
  s.typeAtEnd(P4.slice(41) + '\n');
  s.pause(40000);
  s.rephrase('To conclude, the press was very important for history and ', P5.slice(0, 11));
  s.typeAtEnd(P5.slice(11));
  const target = 'The Printing Press and the Spread of Ideas\n' + P1 + P1_LATE + '\n' + P2 + '\n' + P3_QUOTE + P3 + '\n' + P4 + '\n' + P5;
  return { title: 'The Printing Press and the Spread of Ideas', log: s.log, target, users: { u1: 'Maja Jensen' } };
}

const SOURCE = 'Climate change refers to long-term shifts in temperatures and weather patterns. Such shifts can be natural, due to changes in the sun\'s activity or large volcanic eruptions. But since the 1800s, human activities have been the main driver of climate change, primarily due to the burning of fossil fuels like coal, oil and gas.';
const REWORKED = 'Climate change means long-term shifts in temperatures and weather. Some shifts are natural, for example after large volcanic eruptions. But since the 1800s, human activities have been the main driver, mostly from burning fossil fuels like coal, oil and gas.';

function pastedEssay() {
  const s = new Sim('u2', Date.UTC(2026, 10, 19, 19, 30, 0));
  s.typeAtEnd('What Is Climate Change?\n', { wpm: 34 });
  s.pasteAndRework(SOURCE, REWORKED);
  s.typeAtEnd('\nIn Denmark we can already see this in wetter winters and more frequent storm surges along the coast. ', { wpm: 42 });
  s.typeAtEnd('I think the most important thing is that ordinary people understand the causes, because that makes it easier to support the solutions.', { wpm: 42 });
  const target = 'What Is Climate Change?\n' + REWORKED + '\nIn Denmark we can already see this in wetter winters and more frequent storm surges along the coast. I think the most important thing is that ordinary people understand the causes, because that makes it easier to support the solutions.';
  return { title: 'What Is Climate Change?', log: s.log, target, users: { u2: 'Oscar Nielsen' } };
}

const out = {};
for (const [id, d] of [['DEMOhonest00000000000000000000001', honestEssay()], ['DEMOpasted00000000000000000000002', pastedEssay()]]) {
  out[id] = { title: d.title, changelog: d.log, users: d.users, expectedText: d.target };
}
const file = path.join(__dirname, 'demo-docs.json');
fs.writeFileSync(file, JSON.stringify(out));
if (require.main === module) {
  const P = require('../../src/core.js');
  for (const [id, d] of Object.entries(out)) {
    const parsed = P.parseChangelog(d.changelog);
    const r = P.analyze(parsed);
    const ok = P.cleanText(parsed.doc.text) === d.expectedText;
    console.log(`${d.title}: ${d.changelog.length} edits, rebuilds exactly: ${ok}, active ${Math.round(r.activeMs / 60e3)} min, sessions ${r.sessions.length}, pasted ${Math.round(r.finalPasteShare * 100)}%, flags: ${r.flags.map(f => f.title).join(' | ') || 'none'}`);
    if (!ok) process.exitCode = 1;
  }
}
