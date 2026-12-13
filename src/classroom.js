/*
 * Penmark on Google Classroom: when the page links to student Google Docs,
 * add a button that checks all of them at once. The check itself runs on
 * docs.google.com, so it opens the Docs home page with the list in its address.
 */
(function () {
  'use strict';
  const RE = /docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{25,})/;

  function docIds() {
    const ids = [];
    for (const a of document.querySelectorAll('a[href*="docs.google.com/document"]')) {
      const m = RE.exec(a.href);
      if (m && !ids.includes(m[1])) ids.push(m[1]);
    }
    return ids;
  }

  const host = document.createElement('div');
  const sr = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `button { all: initial; position: fixed; right: 20px; bottom: 20px; z-index: 2147483645; cursor: pointer; box-sizing: border-box;
    display: none; align-items: center; gap: 8px; height: 34px; padding: 0 14px 0 12px; border-radius: 8px;
    font: 500 13px -apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI", system-ui, Roboto, Arial, sans-serif;
    -webkit-font-smoothing: antialiased; color: #fff; background: #18181b;
    box-shadow: 0 0 0 1px rgba(0,0,0,.08), 0 1px 2px rgba(0,0,0,.16), 0 6px 18px -4px rgba(0,0,0,.22); }
    button.show { display: inline-flex; } button:hover { background: #2c2c31; } button:focus-visible { outline: 2px solid #18181b; outline-offset: 2px; }
    svg { display: block; }`;
  const btn = document.createElement('button');
  const NS = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(NS, 'svg');
  icon.setAttribute('width', '12'); icon.setAttribute('height', '12'); icon.setAttribute('viewBox', '0 0 12 12');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M3 1.8v8.4a.6.6 0 0 0 .92.5l6.5-4.2a.6.6 0 0 0 0-1L3.92 1.3A.6.6 0 0 0 3 1.8z');
  path.setAttribute('fill', 'currentColor');
  icon.appendChild(path);
  const label = document.createElement('span');
  btn.append(icon, label);
  btn.title = 'Check every linked Google Doc with Penmark';
  sr.append(style, btn);
  document.documentElement.appendChild(host);

  function refresh() {
    const ids = docIds();
    btn.classList.toggle('show', ids.length > 0);
    label.textContent = `Check ${ids.length} ${ids.length === 1 ? 'document' : 'documents'}`;
  }
  btn.addEventListener('click', () => {
    const ids = docIds();
    if (!ids.length) return;
    window.open(`https://docs.google.com/document/u/0/#penmark-batch=${ids.join(',')}`, '_blank', 'noopener');
  });

  // Classroom is a single-page app, so look again whenever the page changes.
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; refresh(); }, 800);
  }).observe(document.body, { childList: true, subtree: true });
  refresh();
})();
