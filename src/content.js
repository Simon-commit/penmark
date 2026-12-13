/* Penmark: adds the "Replay" button to Google Docs and wires it up. */
(function () {
  'use strict';
  const P = globalThis.Penmark;
  if (!P || document.getElementById('penmark-launch')) return;
  const onDoc = !!P.docIdFromUrl(location.pathname);

  const btn = document.createElement('div');
  btn.id = 'penmark-launch';
  const sr = btn.attachShadow({ mode: 'open' });
  sr.innerHTML = P.ui.html(`<style>${P.ui.LAUNCH_CSS}</style><button title="${onDoc ? 'Replay how this document was written (Alt+Shift+R)' : 'Check several Google Docs at once'}">${P.ui.ICON.play}<span>${onDoc ? 'Replay writing' : 'Check several docs'}</span></button>`);
  document.documentElement.appendChild(btn);
  // hide the launch button while the panel is open
  new MutationObserver(() => { btn.style.display = document.getElementById('penmark-root') ? 'none' : ''; })
    .observe(document.documentElement, { childList: true });

  let busy = false;
  async function run(opts) {
    if (busy || document.getElementById('penmark-root')) return;
    if (!onDoc) { P.ui.openBatchOnly((opts && opts.batchIds) || []); return; }
    busy = true;
    const ld = P.ui.loading();
    try {
      const h = await P.fetchHistory((d, t) => ld.progress(d, t));
      // let the browser paint before the heavier parsing step
      await new Promise(r => setTimeout(r, 30));
      const parsed = P.parseChangelog(h.changelog);
      const res = P.analyze(parsed);
      ld.close();
      P.ui.open({ title: h.title, docId: h.docId }, parsed, res, h.users, opts);
    } catch (e) {
      console.error('[Penmark]', e);
      const msg = e.status === 401 || e.status === 403
        ? 'Google Docs did not allow access to the edit history. You need edit access to this document.'
        : (e.message || 'Something went wrong while reading the edit history.');
      ld.error(msg);
    } finally {
      busy = false;
    }
  }

  sr.querySelector('button').addEventListener('click', () => run());
  document.addEventListener('keydown', e => {
    if (e.altKey && e.shiftKey && (e.key === 'R' || e.key === 'r')) { e.preventDefault(); run(); }
  }, true);

  // From the toolbar popup.
  if (globalThis.chrome && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
      if (msg && msg.type === 'penmark-run') { run(msg.batch ? { openBatch: true } : undefined); reply({ ok: true }); }
    });
  }

  // From Google Classroom: #penmark-batch=id1,id2,... opens the batch checker.
  const m = /[#&]penmark-batch=([a-zA-Z0-9_,-]+)/.exec(location.hash);
  if (m) {
    const ids = m[1].split(',').filter(Boolean);
    history.replaceState(null, '', location.pathname + location.search);
    run({ batchIds: ids });
  }
})();
