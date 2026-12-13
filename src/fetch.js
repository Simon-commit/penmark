/*
 * Penmark fetcher: reads a doc's full edit history from the same internal
 * endpoints the Docs "Version history" panel uses. Runs as a content script on
 * docs.google.com, so requests carry the user's own session and nothing
 * leaves the browser.
 */
(function (root) {
  'use strict';

  const CHUNK = 2000; // revisions per request

  function docIdFromUrl(url) {
    const m = /\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/.exec(url);
    return m ? m[1] : null;
  }

  // Path prefix that keeps the right signed-in account (/document/u/1/...).
  function basePath(url, docId) {
    const m = /\/document\/(u\/\d+\/)?d\//.exec(url);
    return '/document/' + ((m && m[1]) || '') + 'd/' + docId;
  }

  function findToken(html) {
    const patterns = [
      /"info_params"\s*:\s*\{[^}]*?"token"\s*:\s*"([^"]+)"/,
      /info_params[^}]*?token\\?"\s*:\s*\\?"([^"\\]+)/,
      /"token"\s*:\s*"(AC4w5V[^"]+)"/
    ];
    for (const p of patterns) { const m = p.exec(html); if (m) return m[1]; }
    return null;
  }

  function tokenFromPage() {
    for (const s of document.querySelectorAll('script')) {
      const t = findToken(s.textContent || '');
      if (t) return t;
    }
    return null;
  }

  function parseJsonResponse(text) {
    const i = text.indexOf('{');
    if (i < 0) throw new Error('Unexpected response from Google Docs');
    return JSON.parse(text.slice(i));
  }

  async function getJson(url) {
    const r = await fetch(url, { credentials: 'include' });
    if (!r.ok) {
      const err = new Error(`Google Docs returned ${r.status}`);
      err.status = r.status;
      throw err;
    }
    return parseJsonResponse(await r.text());
  }

  // Highest revision number, plus any user names Docs gives us.
  async function getRevisionInfo(base, docId, token) {
    const url = `${base}/revisions/tiles?id=${docId}&start=1&showDetailedRevisions=false&filterNamed=false` +
      (token ? `&token=${encodeURIComponent(token)}` : '') + '&includes_info_params=true';
    const data = await getJson(url);
    let last = 0;
    const tiles = data.tileInfo || data.tiles || [];
    for (const t of tiles) last = Math.max(last, t.end || t.lastRevisionNumber || 0);
    if (!last && typeof data.lastRevisionNumber === 'number') last = data.lastRevisionNumber;
    const users = {};
    const um = data.userMap || {};
    for (const id of Object.keys(um)) users[id] = { name: um[id].name || um[id].n || id, color: um[id].color || um[id].c };
    return { last, users, raw: data };
  }

  async function loadChangelog(base, docId, token, last, onProgress) {
    const all = [];
    for (let start = 1; start <= last; start += CHUNK) {
      const end = Math.min(last, start + CHUNK - 1);
      const url = `${base}/revisions/load?id=${docId}&start=${start}&end=${end}` +
        (token ? `&token=${encodeURIComponent(token)}` : '');
      const data = await getJson(url);
      for (const e of data.changelog || []) all.push(e);
      if (onProgress) onProgress(end, last);
    }
    return all;
  }

  function titleFromHtml(html) {
    const m = /<title>([^<]*)<\/title>/i.exec(html);
    if (!m) return null;
    const t = m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return t.replace(/\s+-\s+Google (Docs|Dokumenter|Documents|Documentos|Dokumente)$/i, '').trim();
  }

  // Load a doc's page to get its token and title (used for other docs and as a fallback).
  async function pageInfo(base) {
    const r = await fetch(`${base}/edit`, { credentials: 'include' });
    if (!r.ok) { const e = new Error(`Google Docs returned ${r.status}`); e.status = r.status; throw e; }
    const page = await r.text();
    return { token: findToken(page), title: titleFromHtml(page) };
  }

  async function historyFor(docId, base, token, title, onProgress) {
    let info;
    try {
      info = await getRevisionInfo(base, docId, token);
    } catch (e) {
      if (e.status === 404) throw e;
      // token may be missing or stale: get a fresh one from the doc's own page
      const p = await pageInfo(base);
      token = p.token; title = title || p.title;
      info = await getRevisionInfo(base, docId, token);
    }
    if (!info.last) throw new Error('No edit history was found. You need edit access to this document.');
    const changelog = await loadChangelog(base, docId, token, info.last, onProgress);
    return { docId, title: title || docId, changelog, users: info.users, lastRevision: info.last };
  }

  // The doc open in this tab.
  async function fetchHistory(onProgress) {
    const docId = docIdFromUrl(location.pathname);
    if (!docId) throw new Error('This is not a Google Doc.');
    const base = basePath(location.pathname, docId);
    return historyFor(docId, base, tokenFromPage(), titleFromHtml(`<title>${document.title}</title>`), onProgress);
  }

  // Any other doc, read from this tab with the same signed-in account.
  async function fetchDocHistory(docId, onProgress) {
    const base = basePath(location.pathname, docId);
    const p = await pageInfo(base);
    return historyFor(docId, base, p.token, p.title, onProgress);
  }

  const api = { docIdFromUrl, basePath, findToken, titleFromHtml, parseJsonResponse, fetchHistory, fetchDocHistory };
  root.Penmark = Object.assign(root.Penmark || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
