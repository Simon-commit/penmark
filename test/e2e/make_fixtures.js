// Builds realistic changelogs for the local browser test.
const fs = require('fs');
const live = require('../fixture-live.json');
const is = (ibi, s) => ({ ty: 'is', ibi, s }), ds = (si, ei) => ({ ty: 'ds', si, ei });
let x = 3; const r = () => (x = (x * 16807) % 2147483647) / 2147483647;

// Essay: two sessions of human drafting by "u1", a reworded paste, and a comment-fix by a teacher "u2".
function essay() {
  const log = []; let t = Date.UTC(2026, 11, 10, 17, 0, 0), len = 0;
  const words = 'the war began when economic pressure grew and many people in the cities felt that their leaders had ignored them for years so they started to organise and speak out'.split(' ');
  const typeWords = (n) => {
    for (let i = 0; i < n; i++) {
      const w = words[Math.floor(r() * words.length)] + (r() < 0.08 ? '.\n' : ' ');
      if (r() < 0.12 && len > 60) { const p = 1 + Math.floor(r() * (len - 20)); log.push([ds(p, p + 3), t += 600 + r() * 2500, 'u1', 0, 'a']); len -= 4; log.push([is(p, 'and '), t += 400 + r() * 1500, 'u1', 0, 'a']); len += 4; }
      for (let k = 0; k < w.length; k += 3) { const s = w.slice(k, k + 3); log.push([is(len + 1, s), t += 120 + r() * (r() < 0.06 ? 9000 : 700), 'u1', 0, 'a']); len += s.length; }
    }
  };
  typeWords(220);
  const pasted = 'The causes of the First World War were complex, involving a tangled web of military alliances, imperial rivalries, an arms race and intense nationalism across Europe, all of which turned a regional crisis in the Balkans into a continental war.';
  log.push([is(len + 1, pasted), t += 4000, 'u1', 0, 'a']); const pStart = len + 1; len += pasted.length;
  // reword the paste over a few minutes
  log.push([ds(pStart + 4, pStart + 45), t += 20000, 'u1', 0, 'a']); len -= 42;
  log.push([is(pStart + 4, 'reasons behind the war'), t += 9000, 'u1', 0, 'a']); len += 22;
  log.push([ds(pStart + 60, pStart + 110), t += 15000, 'u1', 0, 'a']); len -= 51;
  t += 5 * 3600e3; // next evening
  typeWords(180);
  log.push([is(1, 'Title: Why the war started\n'), t += 30000, 'u2', 0, 'b']); len += 27;
  return log;
}

// Auto-typed doc: perfectly in order, no corrections, steady rhythm.
function autotyped() {
  const text = 'Social media has changed the way young people communicate, making it easier to stay in touch but harder to focus. '.repeat(14);
  const log = []; let t = Date.UTC(2026, 11, 11, 20, 0, 0);
  for (let i = 0; i < text.length; i += 4) log.push([is(i + 1, text.slice(i, i + 4)), t += 480 + (i % 5) * 8, 'u3', 0, 'c']);
  return log;
}

const docs = {
  'ESSAYdoc0000000000000000000000001': { title: 'Essay: Why the war started', changelog: essay(), users: { u1: 'Ann Larsen', u2: 'Ms Holm (teacher)' } },
  'AUTOdoc00000000000000000000000002': { title: 'Social media essay', changelog: autotyped(), users: { u3: 'Ben Ravn' } },
  'LIVEdoc00000000000000000000000003': { title: 'Penmark test - safe to delete', changelog: live.changelog, users: { u1: 'Simon Holmen' } },
  'NOACCESS0000000000000000000000004': null
};
fs.writeFileSync(require('path').join(__dirname, 'fixtures.json'), JSON.stringify(docs));
for (const [id, d] of Object.entries(docs)) if (d) console.log(id, d.title, d.changelog.length, 'entries');
