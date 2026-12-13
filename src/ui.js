/*
 * Penmark UI: a panel over the Google Doc with stats, flags, sessions,
 * pastes, a replay player, and a batch checker for many docs. Lives in a
 * shadow root so Docs styles can't leak in.
 *
 * Design system
 *   Type   system UI sans at 12 / 13 / 14 px (+ 20 px figures), tabular numbers;
 *          the document itself in a book serif.
 *   Colour neutrals only; charcoal is the action colour; muted brick red
 *          means "pasted text" and nothing else.
 *   Shape  hairline separators instead of cards; 6 px controls, 10 px panel.
 */
(function (root) {
  'use strict';
  const P = root.Penmark;

  // Google Docs enforces Trusted Types, so every HTML write goes through one policy.
  let policy = null;
  function html(s) {
    if (policy === null) {
      try {
        policy = root.trustedTypes && root.trustedTypes.createPolicy
          ? root.trustedTypes.createPolicy('penmark-ui', { createHTML: x => x }) : false;
      } catch (e) { policy = false; }
    }
    return policy ? policy.createHTML(s) : s;
  }

  // ---------- design tokens ----------
  const C = {
    ink: '#18181b', ink2: '#3f3f46', muted: '#6b6b73', faint: '#9b9ba3',
    line: '#e7e7e4', line2: '#f0f0ee', surface: '#fafaf9', paper: '#ffffff', hover: '#f4f4f2',
    paste: '#b5442e', pasteBg: '#fbebe7', warn: '#9a6412', ok: '#3d7a55', info: '#8a8a92'
  };

  const ICON = {
    play: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.8v8.4a.6.6 0 0 0 .92.5l6.5-4.2a.6.6 0 0 0 0-1L3.92 1.3A.6.6 0 0 0 3 1.8z" fill="currentColor"/></svg>',
    pause: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="2.5" y="1.5" width="2.4" height="9" rx=".6" fill="currentColor"/><rect x="7.1" y="1.5" width="2.4" height="9" rx=".6" fill="currentColor"/></svg>',
    prev: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M8.5 3.5 5 7l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    next: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M5.5 3.5 9 7l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5l7 7m0-7-7 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    arrow: '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5h6M5.5 2.5 8 5 5.5 7.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  const SANS = `-apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI", system-ui, Roboto, "Helvetica Neue", Arial, sans-serif`;
  const SERIF = `"Iowan Old Style", "Charter", "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif`;

  const CSS = `
  :host { all: initial; }
  :root, :host {
    --ink: #18181b; --ink2: #3f3f46; --muted: #6b6b73; --faint: #9b9ba3;
    --line: #e7e7e4; --line2: #f0f0ee; --surface: #fafaf9; --paper: #ffffff; --hover: #f4f4f2;
    --paste: #b5442e; --paste-bg: #fbebe7; --paste-cur: #f6d9d1; --cur: #ececea;
    --warn: #9a6412; --ok: #3d7a55; --info: #8a8a92;
    --doc-ink: #1f1f23; --primary: #18181b; --primary-hover: #2c2c31; --on-primary: #ffffff;
    --bar: #a8a8ae; --bar-ahead: #d9d9d6; --del: #cfcfcc; --del-ahead: #ebebe8; --session: #b9b9b4;
    --backdrop: rgba(24,24,27,.34);
    --panel-shadow: 0 0 0 1px rgba(0,0,0,.06), 0 24px 56px -12px rgba(0,0,0,.28);
    --chevron: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3Cpath d='M2 4l3 3 3-3' fill='none' stroke='%236b6b73' stroke-width='1.3'/%3E%3C/svg%3E");
  }
  @media (prefers-color-scheme: dark) {
    :host {
      --ink: #ececee; --ink2: #c9c9ce; --muted: #9a9aa2; --faint: #6e6e76;
      --line: #2a2a2e; --line2: #232327; --surface: #1b1b1e; --paper: #141416; --hover: #222226;
      --paste: #e2836b; --paste-bg: rgba(226,131,107,.15); --paste-cur: rgba(226,131,107,.30); --cur: #2c2c31;
      --warn: #d8a656; --ok: #74c095; --info: #8a8a92;
      --doc-ink: #e4e4e7; --primary: #ececee; --primary-hover: #ffffff; --on-primary: #141416;
      --bar: #8a8a92; --bar-ahead: #38383d; --del: #5a5a60; --del-ahead: #2c2c31; --session: #55555b;
      --backdrop: rgba(0,0,0,.55);
      --panel-shadow: 0 0 0 1px rgba(255,255,255,.08), 0 24px 56px -12px rgba(0,0,0,.7);
      --chevron: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3Cpath d='M2 4l3 3 3-3' fill='none' stroke='%239a9aa2' stroke-width='1.3'/%3E%3C/svg%3E");
    }
  }
  * { box-sizing: border-box; }
  .backdrop, .backdrop * { font-family: ${SANS}; -webkit-font-smoothing: antialiased; }
  .backdrop { position: fixed; inset: 0; z-index: 2147483646; background: var(--backdrop);
    display: flex; align-items: center; justify-content: center; color-scheme: light dark; color: var(--ink); font-size: 13px; line-height: 1.5; }
  .panel { width: min(1280px, calc(100vw - 48px)); height: calc(100vh - 48px); background: var(--paper); border-radius: 10px;
    box-shadow: var(--panel-shadow); display: flex; flex-direction: column; overflow: hidden; position: relative; }

  /* header */
  header { height: 52px; flex: none; display: flex; align-items: center; gap: 8px; padding: 0 12px 0 20px; border-bottom: 1px solid var(--line); }
  .crumbs { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 10px; font-size: 14px; }
  .mark { font-weight: 600; letter-spacing: -.01em; }
  .sep { color: var(--line); }
  .crumbs .title { color: var(--muted); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }

  /* controls */
  button { font: inherit; font-size: 13px; font-weight: 500; color: var(--ink); background: var(--paper); border: 1px solid var(--line);
    height: 30px; padding: 0 12px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
  button:hover { background: var(--hover); }
  button:focus-visible, select:focus-visible, input:focus-visible, textarea:focus-visible, .row-btn:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
  button:disabled { color: var(--faint); background: var(--paper); cursor: default; }
  button.primary { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
  button.primary:hover { background: var(--primary-hover); }
  button.icon { width: 30px; padding: 0; justify-content: center; }
  button.ghost { border-color: transparent; color: var(--muted); }
  button.ghost:hover { background: var(--hover); color: var(--ink); }
  button.link { height: auto; padding: 0; border: 0; background: none; color: var(--ink); font-size: 12px; gap: 4px; }
  button.link:hover { text-decoration: underline; text-underline-offset: 2px; background: none; }
  select { font: inherit; font-size: 13px; font-weight: 500; color: var(--ink); height: 30px; padding: 0 26px 0 10px; border: 1px solid var(--line); border-radius: 6px;
    background: var(--paper) var(--chevron) no-repeat right 9px center; appearance: none; cursor: pointer; }

  /* layout */
  .body { flex: 1; min-height: 0; display: grid; grid-template-columns: 352px 1fr; }
  .side { background: var(--surface); border-right: 1px solid var(--line); overflow-y: auto; }
  section.block { padding: 20px 20px 18px; border-bottom: 1px solid var(--line); }
  section.block:last-child { border-bottom: 0; }
  h2 { margin: 0 0 12px; font-size: 12px; font-weight: 600; color: var(--muted); letter-spacing: 0; display: flex; justify-content: space-between; }
  h2 .count { font-weight: 500; color: var(--faint); }
  .note { font-size: 12px; color: var(--muted); }
  .faint { color: var(--faint); }
  .num { font-variant-numeric: tabular-nums; }

  /* metrics: one grid, hairline rules */
  .metrics { display: grid; grid-template-columns: repeat(3, 1fr); }
  .metric { padding: 14px 0 12px; border-top: 1px solid var(--line); }
  .metric:nth-child(-n+3) { border-top: 0; padding-top: 2px; }
  .metric + .metric:not(:nth-child(3n+1)) { padding-left: 14px; border-left: 1px solid var(--line); }
  .metric .v { font-size: 20px; font-weight: 600; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1.2; }
  .metric .l { font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.35; }

  /* findings */
  .flag { display: grid; grid-template-columns: 8px 1fr; column-gap: 12px; padding: 12px 0; border-top: 1px solid var(--line); }
  .flag:first-of-type { border-top: 0; padding-top: 0; }
  .flag .mk { width: 8px; height: 8px; border-radius: 2px; margin-top: 6px; }
  .mk.high { background: var(--paste); } .mk.medium { background: var(--warn); } .mk.info { background: var(--info); } .mk.ok { background: var(--ok); }
  .flag b { display: block; font-weight: 600; font-size: 13px; }
  .flag p { margin: 2px 0 0; color: var(--muted); font-size: 12.5px; line-height: 1.5; }
  .flag .link { margin-top: 6px; }
  .caveat { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }

  /* rows */
  .row-btn { display: block; width: 100%; text-align: left; padding: 10px 8px; margin: 0 -8px; width: calc(100% + 16px); border-radius: 6px; cursor: pointer; }
  .row-btn + .row-btn { border-top: 1px solid var(--line); border-radius: 0; }
  .row-btn:hover { background: var(--hover); border-radius: 6px; }
  .row-btn:hover + .row-btn { border-top-color: transparent; }
  .row-top { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; color: var(--muted); }
  .row-top > span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row-top > span:last-child { flex: none; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .row-top .kept.changed { color: var(--warn); }
  .row-main { margin-top: 3px; font-size: 13px; color: var(--ink2); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .row-main.quote { font-family: ${SERIF}; font-size: 13.5px; }
  .person { display: flex; justify-content: space-between; padding: 6px 0; font-size: 13px; }
  .person + .person { border-top: 1px solid var(--line); }
  .person span:last-child { color: var(--muted); font-variant-numeric: tabular-nums; }

  /* document */
  .main { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
  .docwrap { flex: 1; overflow-y: auto; }
  .doc { max-width: 720px; margin: 0 auto; padding: 48px 56px 64px; white-space: pre-wrap; word-wrap: break-word;
    font-family: ${SERIF} !important; font-size: 16.5px; line-height: 1.72; color: var(--doc-ink); }
  .doc * { font-family: inherit; }
  .doc .p { background: var(--paste-bg); box-shadow: inset 0 -1.5px 0 var(--paste); }
  .doc .cur { background: var(--cur); }
  .doc .p.cur { background: var(--paste-cur); }
  .doc .caret { display: inline-block; width: 1.5px; height: 1.15em; background: var(--ink); vertical-align: text-bottom; margin: 0 -0.75px; animation: blink 1.1s steps(1) infinite; }
  @keyframes blink { 50% { opacity: 0; } }
  .empty { font-family: ${SANS}; color: var(--faint); font-size: 13px; }

  /* transport */
  .transport { flex: none; border-top: 1px solid var(--line); padding: 12px 20px 14px; display: flex; flex-direction: column; gap: 10px; }
  .timeline { position: relative; }
  canvas { width: 100%; height: 40px; display: block; cursor: pointer; }
  input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 14px; margin: 0; background: transparent; cursor: pointer; display: block; }
  input[type=range]::-webkit-slider-runnable-track { height: 2px; background: var(--line); border-radius: 1px; }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 12px; margin-top: -5px; border-radius: 50%; background: var(--paper); border: 1.5px solid var(--ink); }
  .tip { position: absolute; bottom: 48px; transform: translateX(-50%); background: var(--ink); color: var(--paper); font-size: 12px; padding: 4px 8px; border-radius: 5px; pointer-events: none; white-space: nowrap; display: none; font-variant-numeric: tabular-nums; }
  .bar { display: flex; align-items: center; gap: 6px; }
  .bar .spacer { flex: 1; }
  .bar .div { width: 1px; height: 18px; background: var(--line); margin: 0 6px; }
  #play { min-width: 84px; justify-content: center; }
  .key { display: flex; align-items: center; gap: 14px; font-size: 12px; color: var(--muted); }
  .key i { display: inline-block; width: 10px; height: 10px; margin-right: 6px; vertical-align: -1px; border-radius: 2px; }
  .time { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; text-align: right; }
  .hint { font-size: 12px; color: var(--faint); }
  kbd { font: inherit; font-size: 11px; color: var(--muted); border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 4px; padding: 0 4px; background: var(--paper); }

  [hidden] { display: none !important; }

  /* review request */
  .ask { background: var(--paper); }
  .ask p { margin: 0; font-size: 12.5px; color: var(--ink2); line-height: 1.5; }
  .ask p b { color: var(--ink); font-weight: 600; }
  .ask-actions { display: flex; gap: 6px; margin-top: 10px; }
  a.btn-like { display: inline-flex; align-items: center; height: 30px; padding: 0 12px; border-radius: 6px; font-size: 13px; font-weight: 500; text-decoration: none; border: 1px solid var(--line); color: var(--ink); }
  a.btn-like.primary { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
  a.btn-like.primary:hover { background: var(--primary-hover); }
  a.btn-like:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }

  /* loading / error */
  .small { width: 360px; height: auto; padding: 24px; }
  .small h3 { margin: 0; font-size: 14px; font-weight: 600; }
  .small p { margin: 4px 0 0; font-size: 12.5px; color: var(--muted); }
  .progress { height: 2px; background: var(--line); margin-top: 18px; overflow: hidden; border-radius: 1px; }
  .progress div { height: 100%; width: 0; background: var(--ink); transition: width .2s ease; }
  .small .actions { margin-top: 18px; display: flex; justify-content: flex-end; }

  /* batch checker */
  .batch { position: absolute; inset: 0; background: var(--paper); display: flex; flex-direction: column; z-index: 2; }
  .batch .scroll { flex: 1; overflow-y: auto; }
  .batch .inner { max-width: 960px; margin: 0 auto; padding: 32px 32px 48px; }
  .batch h1 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -.015em; }
  .batch .lede { margin: 6px 0 20px; color: var(--muted); font-size: 13.5px; max-width: 620px; }
  .batch textarea { display: block; width: 100%; min-height: 112px; font: 12.5px/1.6 ui-monospace, "SF Mono", Menlo, Consolas, monospace; color: var(--ink);
    border: 1px solid var(--line); border-radius: 6px; padding: 10px 12px; background: var(--paper); resize: vertical; }
  textarea::placeholder { color: var(--faint); }
  .batch .go { display: flex; align-items: center; gap: 12px; margin: 12px 0 28px; }
  /* set colour and font explicitly: in quirks-mode pages tables do not inherit them */
  table { width: 100%; border-collapse: collapse; font: inherit; font-size: 13px; color: var(--ink); }
  th { text-align: left; font-size: 12px; font-weight: 500; color: var(--muted); padding: 0 16px 8px 0; border-bottom: 1px solid var(--line); white-space: nowrap; }
  td { padding: 12px 16px 12px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
  td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; }
  td a { color: var(--ink); font-weight: 500; text-decoration: none; }
  td a:hover { text-decoration: underline; text-underline-offset: 2px; }
  td .mk { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 10px; vertical-align: 1px; }
  .mk.wait { background: var(--line); } .mk.err { background: var(--faint); }
  td .findings div + div { margin-top: 2px; }
  .tablenote { margin-top: 12px; }
  `;

  // Reports and proofs are documents: always light, never the dark theme.
  const PRINT_CSS = CSS.replace(':host { all: initial; }', '').replace(/@media \(prefers-color-scheme: dark\) \{[\s\S]*?\n  \}\n/, '').replace(/\.backdrop, \.backdrop \*/, 'body, body *');

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtDur = ms => {
    const m = Math.round(ms / 60e3);
    if (ms > 0 && m === 0) return '<1 min';
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
  };
  const fmtDate = t => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const fmtTime = t => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
  const pct = x => Math.round(x * 100) + '%';
  const num = n => n.toLocaleString();

  // Render doc text with pasted characters and the latest change marked.
  function renderText(doc, pasteIds, cur) {
    const text = doc.text, origin = doc.origin;
    let out = '', run = '', runCls = null;
    const flush = () => { if (run) out += runCls ? `<span class="${runCls}">${esc(run)}</span>` : esc(run); run = ''; };
    for (let i = 0; i <= text.length; i++) {
      if (cur && i === cur.caret) { flush(); out += '<span class="caret" id="caret"></span>'; }
      if (i === text.length) break;
      const ch = text[i], code = ch.charCodeAt(0);
      if (code < 32 && ch !== '\n' && ch !== '\t' && code !== 11) continue;
      const o = origin[i];
      let cls = pasteIds.has(o) ? 'p' : null;
      if (cur && o === cur.id) cls = cls ? 'p cur' : 'cur';
      if (cls !== runCls) { flush(); runCls = cls; }
      run += code === 11 ? '\n' : ch;
    }
    flush();
    return out;
  }

  function metricsHtml(res) {
    const wpm = Math.round(res.charsPerActiveMin / 5);
    const m = (v, l, t) => `<div class="metric" title="${t}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
    return `<div class="metrics">${[
      m(fmtDur(res.activeMs), 'Active time', 'Time spent writing, not counting pauses over two minutes'),
      m(res.sessions.length, res.sessions.length === 1 ? 'Session' : 'Sessions', 'Separate sittings, split by breaks of 20 minutes or more'),
      m(wpm || '–', 'Words / min', 'Typing speed while active'),
      m(pct(res.finalPasteShare || 0), 'Text pasted', 'Share of the final text that was pasted from outside the document'),
      m(res.pastes.length, res.pastes.length === 1 ? 'Paste' : 'Pastes', 'Pastes from outside the document'),
      m(pct(res.revisionRatio || 0), 'Text deleted', 'Share of everything written that was later deleted')
    ].join('')}</div>`;
  }

  const okFlag = { level: 'ok', title: 'Nothing unusual', detail: 'The history looks like ordinary drafting.' };
  const CAVEAT = 'These are patterns in the edit history, not proof. Talk with the writer before drawing conclusions.';

  function flagsHtml(flags, withJump) {
    return flags.map(f => `<div class="flag"><span class="mk ${f.level}"></span><div><b>${esc(f.title)}</b><p>${esc(f.detail)}</p>` +
      (withJump && typeof f.jump === 'number' ? `<button class="link" data-jump="${f.jump}">Show in replay ${ICON.arrow}</button>` : '') + '</div></div>').join('');
  }

  const isReworded = p => p.keptShare < 0.85 && p.keptShare > 0.1;

  function buildReport(meta, parsed, res, users) {
    const pasteIds = new Set(res.pastes.map(p => p.id));
    const name = id => (users[id] && users[id].name) || 'Unknown editor';
    const flags = res.flags.length ? res.flags : [okFlag];
    const first = parsed.events.length ? parsed.events[0].t : Date.now();
    const last = parsed.events.length ? parsed.events[parsed.events.length - 1].t : Date.now();
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Writing report: ${esc(meta.title)}</title>
<style>${PRINT_CSS}
body { margin: 0; background: ${C.paper}; color: ${C.ink}; font-size: 13px; line-height: 1.5; }
.page { max-width: 760px; margin: 0 auto; padding: 56px 40px 72px; }
.eyebrow { font-size: 12px; color: ${C.muted}; }
h1 { margin: 4px 0 4px; font-size: 24px; font-weight: 600; letter-spacing: -.02em; }
.meta { color: ${C.muted}; font-size: 13px; }
.rpt-section { margin-top: 36px; }
.rpt-section > h2 { font-size: 13px; color: ${C.ink}; padding-bottom: 8px; border-bottom: 1px solid ${C.ink}; margin-bottom: 14px; }
.metrics { margin-top: 28px; padding: 16px 0; border-top: 1px solid ${C.line}; border-bottom: 1px solid ${C.line}; grid-template-columns: repeat(6, 1fr); }
.metrics .metric { border-top: 0; padding: 0 0 0 14px; } .metrics .metric:first-child { padding-left: 0; }
.metrics .metric + .metric { border-left: 1px solid ${C.line}; }
.row { padding: 10px 0; border-top: 1px solid ${C.line}; } .row:first-of-type { border-top: 0; padding-top: 0; }
.doc { max-width: none; padding: 0; font-size: 15px; }
.footer { margin-top: 48px; padding-top: 12px; border-top: 1px solid ${C.line}; font-size: 12px; color: ${C.faint}; }
@media print { .page { padding: 0; } @page { margin: 18mm; } .rpt-section { break-inside: avoid-page; } }
</style></head><body><div class="page">
<div class="eyebrow">Writing process report</div>
<h1>${esc(meta.title)}</h1>
<div class="meta">Written ${fmtDate(first)} – ${fmtDate(last)} · ${num(parsed.events.length)} recorded edits</div>
${metricsHtml(res)}
<div class="rpt-section"><h2>Findings</h2>${flagsHtml(flags, false)}<p class="note caveat">${CAVEAT}</p></div>
<div class="rpt-section"><h2>Writing sessions</h2>
${res.sessions.map(s => `<div class="row"><div class="row-top"><span>${fmtDate(s.start)}</span><span class="num">${fmtDur(s.activeMs)} active</span></div><div class="row-main num">${num(s.typed)} typed · ${num(s.pasted)} pasted · ${num(s.deleted)} deleted</div></div>`).join('')}</div>
<div class="rpt-section"><h2>Editors</h2>
${Object.entries(res.authors).map(([id, a]) => `<div class="person"><span>${esc(name(id))}</span><span>${num(a.typed)} typed · ${num(a.pasted)} pasted · ${num(a.deleted)} deleted</span></div>`).join('')}</div>
<div class="rpt-section"><h2>Pastes from outside the document</h2>
${res.pastes.map(p => `<div class="row"><div class="row-top"><span>${fmtDate(p.t)} · ${num(p.len)} characters</span><span class="kept${isReworded(p) ? ' changed' : ''}">${pct(p.keptShare)} kept</span></div><div class="row-main quote" style="-webkit-line-clamp:unset">${esc(P.cleanText(p.text).trim())}</div></div>`).join('') || '<p class="note">None.</p>'}</div>
<div class="rpt-section"><h2>Final text</h2><p class="note" style="margin:-6px 0 14px">Pasted text is underlined in red.</p>
<div class="doc">${renderText(parsed.doc, pasteIds, null)}</div></div>
<div class="footer">Generated ${fmtDate(Date.now())} with Penmark. The edit history was read in the browser and not sent anywhere.</div>
</div></body></html>`;
  }


  // ---------- proof of authorship (student-facing) ----------
  async function fingerprint(text) {
    const data = new TextEncoder().encode(P.cleanText(text));
    const buf = await root.crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function mainAuthor(res) {
    let best = null, n = -1;
    for (const [id, a] of Object.entries(res.authors)) if (a.typed + a.pasted > n) { n = a.typed + a.pasted; best = id; }
    return best;
  }

  // Activity across the whole writing period as an inline SVG strip, one band per session.
  function timelineSvg(parsed, res, width) {
    const W = width || 680, H = 56, gap = 14;
    const ses = res.sessions;
    if (!ses.length) return '';
    const totalActive = ses.reduce((s, x) => s + Math.max(x.end - x.start, 60e3), 0);
    const usable = W - gap * (ses.length - 1);
    let x = 0, out = '';
    const ev = parsed.events;
    ses.forEach((s, si) => {
      const span = Math.max(s.end - s.start, 60e3);
      const w = Math.max(24, usable * span / totalActive);
      const bins = Math.max(4, Math.round(w / 4)), counts = new Array(bins).fill(0), pastes = new Array(bins).fill(0);
      const last = si + 1 < ses.length ? ses[si + 1].firstEvent : ev.length;
      for (let i = s.firstEvent; i < last; i++) {
        const e = ev[i];
        const b = Math.min(bins - 1, Math.floor(((e.t - s.start) / span) * bins));
        if (e.kind === 'ins' && e.source === 'paste') pastes[b] = 1;
        else if (e.kind !== 'reset') counts[b] += e.len || 1;
      }
      const max = Math.max(1, ...counts), bw = w / bins;
      for (let b = 0; b < bins; b++) {
        const h = counts[b] ? Math.max(2, Math.sqrt(counts[b] / max) * (H - 20)) : 0;
        if (h) out += `<rect x="${(x + b * bw + 0.5).toFixed(1)}" y="${(H - 18 - h).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${h.toFixed(1)}" fill="#a8a8ae"/>`;
        if (pastes[b]) out += `<rect x="${(x + b * bw + bw / 2 - 1).toFixed(1)}" y="2" width="2" height="${H - 20}" fill="${C.paste}"/>`;
      }
      out += `<rect x="${x.toFixed(1)}" y="${H - 18}" width="${w.toFixed(1)}" height="1" fill="${C.line}"/>`;
      out += `<text x="${x.toFixed(1)}" y="${H - 4}" font-size="11" fill="${C.muted}" font-family="${SANS.replace(/"/g, "'")}">${esc(new Date(s.start).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }))}</text>`;
      x += w + gap;
    });
    return `<svg width="100%" viewBox="0 0 ${W} ${H}" role="img" aria-label="Writing activity in each session">${out}</svg>`;
  }

  function buildCertificate(meta, parsed, res, users, hash) {
    const pasteIds = new Set(res.pastes.map(p => p.id));
    const name = id => (users[id] && users[id].name) || 'Unknown writer';
    const author = mainAuthor(res);
    const flags = res.flags.length ? res.flags : [okFlag];
    const ev = parsed.events;
    const first = ev.length ? ev[0].t : Date.now(), last = ev.length ? ev[ev.length - 1].t : Date.now();
    const typedShare = 1 - (res.finalPasteShare || 0);
    const docUrl = meta.docId ? `https://docs.google.com/document/d/${meta.docId}/edit` : '';
    const sentence = `${esc(name(author))} wrote this document over ${res.sessions.length === 1 ? 'one session' : res.sessions.length + ' sessions'}, ` +
      `with ${fmtDur(res.activeMs)} of active writing and ${num(res.eventCount)} recorded edits. ` +
      `${pct(typedShare)} of the final text was typed in the document` + (res.pastes.length ? ` and ${pct(res.finalPasteShare)} was pasted from elsewhere.` : '.');
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Proof of authorship: ${esc(meta.title)}</title>
<style>${PRINT_CSS}
body { margin: 0; background: ${C.paper}; color: ${C.ink}; font-size: 13px; line-height: 1.5; }
.page { max-width: 760px; margin: 0 auto; padding: 56px 40px 72px; }
.top { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 14px; border-bottom: 1px solid ${C.ink}; }
.top .mark { font-size: 13px; } .top .kind { font-size: 12px; color: ${C.muted}; }
h1 { margin: 36px 0 6px; font-size: 28px; font-weight: 600; letter-spacing: -.02em; line-height: 1.2; }
.by { font-size: 14px; color: ${C.muted}; }
.statement { margin: 28px 0 0; font-family: ${SERIF}; font-size: 18px; line-height: 1.6; color: #1f1f23; max-width: 640px; }
.metrics { margin-top: 32px; padding: 16px 0; border-top: 1px solid ${C.line}; border-bottom: 1px solid ${C.line}; grid-template-columns: repeat(6, 1fr); }
.metrics .metric { border-top: 0; padding: 0 0 0 14px; } .metrics .metric:first-child { padding-left: 0; }
.metrics .metric + .metric { border-left: 1px solid ${C.line}; }
.rpt-section { margin-top: 36px; }
.rpt-section > h2 { font-size: 13px; color: ${C.ink}; padding-bottom: 8px; border-bottom: 1px solid ${C.line}; margin-bottom: 14px; }
.row { padding: 10px 0; border-top: 1px solid ${C.line}; } .row:first-of-type { border-top: 0; padding-top: 0; }
.verify { display: grid; grid-template-columns: 140px 1fr; row-gap: 10px; column-gap: 16px; font-size: 13px; }
.verify dt { color: ${C.muted}; } .verify dd { margin: 0; word-break: break-all; }
.verify a { color: ${C.ink}; }
.hash { font: 12px/1.5 ui-monospace, "SF Mono", Menlo, Consolas, monospace !important; }
.doc { max-width: none; padding: 0; font-size: 15px; }
.footer { margin-top: 48px; padding-top: 12px; border-top: 1px solid ${C.line}; font-size: 12px; color: ${C.faint}; }
@media print { .page { padding: 0; } @page { margin: 18mm; } .rpt-section { break-inside: avoid-page; } .fulltext { break-before: page; } }
</style></head><body><div class="page">
<div class="top"><span class="mark">Penmark</span><span class="kind">Proof of authorship</span></div>
<h1>${esc(meta.title)}</h1>
<div class="by">Written by ${esc(name(author))} · ${fmtDate(first)} – ${fmtDate(last)}</div>
<p class="statement">${sentence}</p>
${metricsHtml(res)}
<div class="rpt-section"><h2>Writing activity</h2>${timelineSvg(parsed, res)}
<p class="note" style="margin-top:6px">Each block is one writing session. Grey bars show typing and editing; red marks show pastes.</p></div>
<div class="rpt-section"><h2>Findings</h2>${flagsHtml(flags, false)}<p class="note caveat">Penmark shows every finding, including ones that may need explaining. ${CAVEAT}</p></div>
<div class="rpt-section"><h2>Writing sessions</h2>
${res.sessions.map(s => `<div class="row"><div class="row-top"><span>${fmtDate(s.start)}</span><span class="num">${fmtDur(s.activeMs)} active</span></div><div class="row-main num">${num(s.typed)} typed · ${num(s.pasted)} pasted · ${num(s.deleted)} deleted</div></div>`).join('')}</div>
<div class="rpt-section"><h2>How to verify</h2><dl class="verify">
<dt>Document</dt><dd>${docUrl ? `<a href="${docUrl}">${esc(docUrl)}</a>` : '—'}</dd>
<dt>Replay</dt><dd>Open the document with edit access and choose <b>Replay writing</b> in Penmark to watch every edit in order.</dd>
<dt>Text fingerprint</dt><dd class="hash">${hash || '—'}</dd>
<dt></dt><dd class="note">A SHA-256 fingerprint of the final text. If the document is changed later, a new report will show a different fingerprint.</dd>
</dl></div>
<div class="rpt-section fulltext"><h2>Final text</h2>${res.pastes.length ? '<p class="note" style="margin:-6px 0 14px">Pasted text is underlined in red.</p>' : ''}
<div class="doc">${renderText(parsed.doc, pasteIds, null)}</div></div>
<div class="footer">Generated ${fmtDate(Date.now())} with Penmark from the document's own edit history. Nothing was uploaded.</div>
</div></body></html>`;
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const safeName = s => (s || 'document').replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().slice(0, 60) || 'document';

  // ---------- main panel ----------
  function open(meta, parsed, res, users, opts) {
    opts = opts || {};
    const host = document.createElement('div');
    host.id = 'penmark-root';
    const sr = host.attachShadow({ mode: 'open' });
    document.documentElement.appendChild(host);
    const pasteIds = new Set(res.pastes.map(p => p.id));
    const name = id => (users[id] && users[id].name) || 'Unknown editor';
    const flags = res.flags.length ? res.flags : [okFlag];
    const events = parsed.events;
    const times = P.replayTimes(parsed);
    const total = events.length ? times[events.length - 1] : 0;
    const pasteEvents = res.pastes.map(p => p.id);
    const authors = Object.entries(res.authors);

    sr.innerHTML = html(`<style>${CSS}</style>
    <div class="backdrop"><div class="panel" role="dialog" aria-label="Penmark writing replay">
      <header>
        <div class="crumbs"><span class="mark">Penmark</span><span class="sep">/</span><span class="title">${esc(meta.title)}</span></div>
        <button id="batch" class="ghost">Check other docs</button>
        <button id="cert" title="A shareable summary for the writer to send, e.g. to a teacher">Proof of authorship</button>
        <button id="report" title="Full report with findings, sessions, pastes and the final text">Download report</button>
        <button id="close" class="icon ghost" title="Close (Esc)" aria-label="Close">${ICON.close}</button>
      </header>
      <div class="body">
        <aside class="side">
          <section class="block ask" id="ask" hidden>
            <p><b>Finding Penmark useful?</b> A short review helps other teachers find it. It takes a minute.</p>
            <div class="ask-actions"><a class="btn-like primary" id="askGo" target="_blank" rel="noopener">Leave a review</a><button class="ghost" id="askLater">Not now</button></div>
          </section>
          <section class="block">${metricsHtml(res)}</section>
          <section class="block"><h2>Findings</h2>${flagsHtml(flags, true)}<p class="note caveat">${CAVEAT}</p></section>
          <section class="block"><h2>Pastes from outside <span class="count">${res.pastes.length}</span></h2>
            ${res.pastes.map(p => `<div class="row-btn" tabindex="0" data-jump="${p.id}">
              <div class="row-top"><span>${fmtDate(p.t)} · ${num(p.len)} chars${authors.length > 1 ? ' · ' + esc(name(p.user)) : ''}</span><span class="kept${isReworded(p) ? ' changed' : ''}">${pct(p.keptShare)} kept</span></div>
              <div class="row-main quote">${esc(P.cleanText(p.text).trim())}</div></div>`).join('') || '<div class="note">None found.</div>'}</section>
          <section class="block"><h2>Writing sessions <span class="count">${res.sessions.length}</span></h2>
            ${res.sessions.map(s => `<div class="row-btn" tabindex="0" data-jump="${s.firstEvent}" data-before="1">
              <div class="row-top"><span>${fmtDate(s.start)}</span><span class="num">${fmtDur(s.activeMs)}</span></div>
              <div class="row-main num">${num(s.typed)} typed · ${num(s.pasted)} pasted · ${num(s.deleted)} deleted</div></div>`).join('')}</section>
          <section class="block"><h2>Editors <span class="count">${authors.length}</span></h2>
            ${authors.map(([id, a]) => `<div class="person"><span>${esc(name(id))}</span><span>${num(a.typed + a.pasted)} chars</span></div>`).join('')}</section>
        </aside>
        <div class="main">
          <div class="docwrap" id="docwrap"><div class="doc" id="doc"></div></div>
          <div class="transport">
            <div class="timeline"><canvas id="chart" aria-label="Writing activity over time"></canvas><div class="tip" id="tip"></div>
              <input type="range" id="scrub" aria-label="Replay position" min="0" max="${Math.max(1, Math.round(total))}" value="${Math.round(total)}" step="1"></div>
            <div class="bar">
              <button id="play" class="primary" title="Play / pause (Space)"><span id="playIcon">${ICON.play}</span><span id="playLabel">Play</span></button>
              <button id="prevPaste" class="icon" title="Previous paste" aria-label="Previous paste">${ICON.prev}</button>
              <button id="nextPaste" class="icon" title="Next paste" aria-label="Next paste">${ICON.next}</button>
              <select id="speed" title="Playback speed. Long pauses are always skipped." aria-label="Playback speed">
                <option value="1">1×</option><option value="4" selected>4×</option><option value="16">16×</option><option value="64">64×</option><option value="256">256×</option></select>
              <span class="div"></span>
              <div class="key"><span><i style="background:var(--paste-bg);box-shadow:inset 0 -2px 0 var(--paste)"></i>Pasted</span><span><i style="background:var(--cur)"></i>Latest change</span></div>
              <span class="spacer"></span>
              <span class="time" id="time"></span>
            </div>
            <div class="hint"><kbd>Space</kbd> play or pause &nbsp; <kbd>←</kbd> <kbd>→</kbd> step &nbsp; <kbd>Esc</kbd> close</div>
          </div>
        </div>
      </div>
    </div></div>`);

    const $ = id => sr.getElementById(id);
    const docEl = $('doc'), scrub = $('scrub'), timeEl = $('time'), playBtn = $('play');
    let pos = events.length, vt = total, timer = null, doc = P.stateAt(parsed, pos);

    function setPlaying(on) {
      $('playIcon').innerHTML = html(on ? ICON.pause : ICON.play);
      $('playLabel').textContent = on ? 'Pause' : 'Play';
    }

    function draw(follow) {
      const last = pos > 0 ? events[pos - 1] : null;
      let cur = null;
      if (last && pos < events.length) {
        cur = { id: last.kind === 'ins' ? last.id : -1, caret: last.kind === 'ins' ? last.pos + last.len : last.pos };
      }
      const body = renderText(doc, pasteIds, cur);
      docEl.innerHTML = html(body || '<span class="empty">The document is empty at this point.</span>');
      scrub.value = Math.round(vt);
      timeEl.textContent = last ? `${fmtDate(last.t)}  ·  Edit ${num(pos)} of ${num(events.length)}` : `Start  ·  Edit 0 of ${num(events.length)}`;
      if (follow) { const c = sr.getElementById('caret'); if (c) c.scrollIntoView({ block: 'center' }); }
      $('prevPaste').disabled = !pasteEvents.some(id => id + 1 < pos);
      $('nextPaste').disabled = !pasteEvents.some(id => id + 1 > pos);
      drawChart();
    }

    // jump so that event index i has just been applied (or, with before, is about to be)
    function seekEvent(i, before) {
      pos = Math.max(0, Math.min(events.length, before ? i : i + 1));
      vt = pos > 0 ? times[pos - 1] : 0;
      doc = P.stateAt(parsed, pos);
      draw(true);
    }
    function seekTime(ms) {
      vt = Math.max(0, Math.min(total, ms));
      pos = vt <= 0 ? 0 : vt >= total ? events.length : P.indexAtTime(times, vt);
      doc = P.stateAt(parsed, pos);
      draw(true);
    }

    function tick() {
      vt = Math.min(total, vt + 50 * +$('speed').value);
      const target = vt >= total ? events.length : P.indexAtTime(times, vt);
      while (pos < target) P.applyEvent(doc, events[pos++]);
      draw(true);
      if (pos >= events.length) stop();
    }
    function play() {
      if (pos >= events.length) seekTime(0);
      setPlaying(true);
      timer = setInterval(tick, 50);
    }
    function stop() { clearInterval(timer); timer = null; setPlaying(false); }

    // activity over replay time: typing (grey), pastes (red ticks), session breaks (dotted), playhead (ink)
    const N = 220;
    const buckets = P.activityBuckets(parsed, N, times);
    const sessionStarts = res.sessions.slice(1).map(s => times[s.firstEvent]);
    function drawChart() {
      const c = $('chart'), dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth, h = c.clientHeight;
      if (!w) return;
      c.width = w * dpr; c.height = h * dpr;
      const g = c.getContext('2d'); g.scale(dpr, dpr);
      const cs = getComputedStyle(host), v = k => cs.getPropertyValue(k).trim();
      const col = { bar: v('--bar'), ahead: v('--bar-ahead'), del: v('--del'), delAhead: v('--del-ahead'), paste: v('--paste'), line: v('--line'), session: v('--session'), ink: v('--ink') };
      const max = Math.max(1, ...buckets.map(b => b.typed + b.deleted));
      const bw = w / N, base = h - 1, px = total ? (vt / total) * w : w;
      buckets.forEach((b, i) => {
        const x = i * bw;
        const th = Math.max(b.typed ? 1.5 : 0, Math.sqrt(b.typed / max) * (h - 8));
        const dh = Math.sqrt(b.deleted / max) * (h - 8) * 0.5;
        const past = x <= px;
        g.fillStyle = past ? col.bar : col.ahead; g.fillRect(x + 0.5, base - th, Math.max(1, bw - 1), th);
        if (dh) { g.fillStyle = past ? col.del : col.delAhead; g.fillRect(x + 0.5, base - th - dh, Math.max(1, bw - 1), dh); }
        if (b.pasted) { g.fillStyle = col.paste; g.fillRect(x + bw / 2 - 1, 2, 2, h - 3); }
      });
      g.fillStyle = col.line; g.fillRect(0, base, w, 1);
      g.strokeStyle = col.session; g.lineWidth = 1; g.setLineDash([2, 3]);
      for (const st of sessionStarts) { const x = Math.round(total ? (st / total) * w : 0) + 0.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      g.setLineDash([]);
      g.fillStyle = col.ink; g.fillRect(Math.round(px) - 0.75, 0, 1.5, h);
    }
    const chart = $('chart'), tip = $('tip');
    const timeAtX = e => { const r = chart.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * total; };
    chart.addEventListener('mousemove', e => {
      if (!events.length) return;
      const i = Math.min(events.length - 1, Math.max(0, P.indexAtTime(times, timeAtX(e)) - 1));
      const r = chart.getBoundingClientRect();
      tip.style.left = Math.max(70, Math.min(r.width - 70, e.clientX - r.left)) + 'px';
      tip.style.display = 'block';
      tip.textContent = fmtTime(events[i].t);
    });
    chart.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
    chart.addEventListener('click', e => { stop(); seekTime(timeAtX(e)); });

    function closePanel() { stop(); host.remove(); document.removeEventListener('keydown', onKey, true); }
    function onKey(e) {
      if (!host.isConnected) return document.removeEventListener('keydown', onKey, true);
      if (sr.querySelector('.batch')) { if (e.key === 'Escape') { e.stopPropagation(); sr.querySelector('.batch').remove(); } return; }
      const k = e.key;
      if (k === 'Escape') closePanel();
      else if (k === ' ') timer ? stop() : play();
      else if (k === 'ArrowRight') { stop(); if (pos < events.length) { P.applyEvent(doc, events[pos++]); vt = times[pos - 1]; draw(true); } }
      else if (k === 'ArrowLeft') { stop(); if (pos > 0) seekEvent(pos - 1, true); }
      else if (k === 'Enter' && sr.activeElement && sr.activeElement.dataset && sr.activeElement.dataset.jump) sr.activeElement.click();
      else return;
      e.preventDefault(); e.stopPropagation();
    }
    document.addEventListener('keydown', onKey, true);
    const scheme = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : null;
    if (scheme && scheme.addEventListener) scheme.addEventListener('change', () => host.isConnected && drawChart());

    $('close').onclick = closePanel;
    sr.querySelector('.backdrop').addEventListener('click', e => { if (e.target.classList.contains('backdrop')) closePanel(); });
    playBtn.onclick = () => (timer ? stop() : play());
    $('prevPaste').onclick = () => { stop(); const prev = pasteEvents.filter(id => id + 1 < pos).pop(); if (prev !== undefined) seekEvent(prev); };
    $('nextPaste').onclick = () => { stop(); const next = pasteEvents.find(id => id + 1 > pos); if (next !== undefined) seekEvent(next); };
    scrub.oninput = () => { stop(); seekTime(+scrub.value); };
    sr.querySelectorAll('[data-jump]').forEach(el => {
      el.addEventListener('click', e => { e.stopPropagation(); stop(); seekEvent(+el.dataset.jump, el.dataset.before === '1'); });
    });
    $('report').onclick = () => download(`Writing report - ${safeName(meta.title)}.html`, buildReport(meta, parsed, res, users), 'text/html');
    $('cert').onclick = async () => {
      let hash = null;
      try { hash = await fingerprint(parsed.doc.text); } catch (e) { /* no crypto: leave blank */ }
      download(`Proof of authorship - ${safeName(meta.title)}.html`, buildCertificate(meta, parsed, res, users, hash), 'text/html');
    };
    $('batch').onclick = () => openBatch(sr, opts.batchIds || []);

    reviewPrompt(sr).catch(() => {});

    requestAnimationFrame(() => {
      draw(false);
      const preset = opts.batchIds || [];
      if (preset.length || opts.openBatch) openBatch(sr, preset, preset.length > 0);
    });
    return host;
  }


  // ---------- review request ----------
  // Ratings decide where Penmark appears in the Chrome Web Store, so after a few
  // successful uses it asks once, politely. Only counts are stored, on this device.
  const ASK_FIRST = 3, ASK_AGAIN = 10;
  async function reviewPrompt(sr) {
    const c = root.chrome;
    if (!c || !c.storage || !c.storage.local || !c.runtime || !c.runtime.id) return;
    const st = await c.storage.local.get(['pmOpens', 'pmAskAt', 'pmReviewed']);
    const opens = (st.pmOpens || 0) + 1;
    await c.storage.local.set({ pmOpens: opens });
    if (st.pmReviewed || opens < (st.pmAskAt || ASK_FIRST)) return;
    const box = sr.getElementById('ask');
    if (!box) return;
    const go = sr.getElementById('askGo');
    go.href = `https://chromewebstore.google.com/detail/${c.runtime.id}/reviews`;
    box.hidden = false;
    go.addEventListener('click', () => { c.storage.local.set({ pmReviewed: true }); box.hidden = true; });
    sr.getElementById('askLater').addEventListener('click', () => { c.storage.local.set({ pmAskAt: opens + ASK_AGAIN }); box.hidden = true; });
  }

  // ---------- batch checker ----------
  function extractDocIds(text) {
    const ids = [];
    const re = /(?:docs\.google\.com\/document\/(?:u\/\d+\/)?d\/|^|[\s,;])([a-zA-Z0-9_-]{25,})(?=[\/?#\s,;]|$)/gm;
    let m;
    while ((m = re.exec(text))) if (!ids.includes(m[1])) ids.push(m[1]);
    return ids;
  }

  function openBatch(sr, presetIds, autorun, onBack) {
    if (sr.querySelector('.batch')) return;
    const wrap = document.createElement('div');
    wrap.className = 'batch';
    wrap.innerHTML = html(`
      <header>
        <div class="crumbs"><span class="mark">Penmark</span><span class="sep">/</span><span class="title">Check several documents</span></div>
        <button id="bcsv" disabled>Download CSV</button>
        <button id="bclose" class="${onBack ? 'icon ghost' : ''}" ${onBack ? 'title="Close (Esc)" aria-label="Close"' : ''}>${onBack ? ICON.close : 'Back to replay'}</button>
      </header>
      <div class="scroll"><div class="inner">
        <h1>Check several documents</h1>
        <p class="lede">Paste links to Google Docs in any format, for example a list of student work copied from Google Classroom. You need edit access to each document. Everything runs in this browser tab.</p>
        <textarea id="blinks" spellcheck="false" placeholder="https://docs.google.com/document/d/…">${esc(presetIds.map(id => 'https://docs.google.com/document/d/' + id + '/edit').join('\n'))}</textarea>
        <div class="go"><button id="brun" class="primary">Check documents</button><span class="note" id="bstatus"></span></div>
        <div id="bresults"></div>
      </div></div>`);
    sr.querySelector('.panel').appendChild(wrap);
    const q = id => wrap.querySelector('#' + id);
    let rows = [];
    q('bclose').onclick = () => (onBack ? onBack() : wrap.remove());

    function renderTable() {
      const sorted = rows.slice().sort((a, b) => (b.res ? b.res.score : -1) - (a.res ? a.res.score : -1));
      q('bresults').innerHTML = html(`<table><thead><tr><th>Document</th><th class="n">Active</th><th class="n">Sessions</th><th class="n">Pasted</th><th>Findings</th></tr></thead><tbody>
        ${sorted.map(r => {
          const url = `https://docs.google.com/document/d/${r.id}/edit`;
          if (!r.res) return `<tr><td><span class="mk ${r.error ? 'err' : 'wait'}"></span><a href="${url}" target="_blank" rel="noopener">${r.title ? esc(r.title) : `<span class="faint">${r.error ? 'Unavailable document' : 'Loading…'}</span>`}</a></td><td colspan="4" class="note">${esc(r.error || 'Waiting…')}</td></tr>`;
          const top = r.res.flags.filter(f => f.level !== 'info');
          const lvl = top.some(f => f.level === 'high') ? 'high' : top.length ? 'medium' : 'ok';
          return `<tr><td><span class="mk ${lvl}"></span><a href="${url}" target="_blank" rel="noopener">${esc(r.title)}</a></td>
            <td class="n">${fmtDur(r.res.activeMs)}</td><td class="n">${r.res.sessions.length}</td><td class="n">${pct(r.res.finalPasteShare || 0)}</td>
            <td class="findings">${top.length ? top.map(f => `<div>${esc(f.title)}</div>`).join('') : '<span class="faint">Nothing unusual</span>'}</td></tr>`;
        }).join('')}</tbody></table>
        <p class="note tablenote">Most unusual first. Open a document and choose Replay writing to see how it was written.</p>`);
    }

    async function run() {
      const ids = extractDocIds(q('blinks').value);
      if (!ids.length) { q('bstatus').textContent = 'No Google Docs links found.'; return; }
      q('brun').disabled = true; q('bcsv').disabled = true;
      rows = ids.map(id => ({ id }));
      renderTable();
      let done = 0, next = 0;
      async function worker() {
        while (next < rows.length) {
          const r = rows[next++];
          try {
            const h = await P.fetchDocHistory(r.id);
            r.title = h.title;
            r.res = P.analyze(P.parseChangelog(h.changelog));
          } catch (e) {
            r.error = e.status === 401 || e.status === 403 || e.status === 404
              ? 'No access. You need edit access to this document.' : (e.message || 'Could not read this document.');
          }
          done++;
          q('bstatus').textContent = `Checked ${done} of ${rows.length}`;
          renderTable();
        }
      }
      await Promise.all([worker(), worker(), worker()]);
      q('brun').disabled = false; q('bcsv').disabled = false;
    }
    q('brun').onclick = run;
    q('bcsv').onclick = () => {
      const cell = v => `"${String(v).replace(/"/g, '""')}"`;
      const lines = [['Document', 'Link', 'Active minutes', 'Sessions', 'Pasted share', 'Outside pastes', 'Findings'].map(cell).join(',')];
      for (const r of rows) {
        const url = `https://docs.google.com/document/d/${r.id}/edit`;
        if (!r.res) { lines.push([r.title || r.id, url, '', '', '', '', r.error || ''].map(cell).join(',')); continue; }
        lines.push([r.title, url, Math.round(r.res.activeMs / 60e3), r.res.sessions.length, pct(r.res.finalPasteShare || 0), r.res.pastes.length,
          r.res.flags.map(f => f.title).join('; ')].map(cell).join(','));
      }
      download('Penmark check.csv', '﻿' + lines.join('\r\n'), 'text/csv');
    };
    if (autorun) run();
  }

  // Batch checker on its own, for pages without an open doc (e.g. the Docs home page).
  function openBatchOnly(ids) {
    if (document.getElementById('penmark-root')) return;
    const host = document.createElement('div');
    host.id = 'penmark-root';
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = html(`<style>${CSS}</style><div class="backdrop"><div class="panel" role="dialog" aria-label="Penmark"></div></div>`);
    document.documentElement.appendChild(host);
    const close = () => { host.remove(); document.removeEventListener('keydown', onKey, true); };
    function onKey(e) { if (e.key === 'Escape' && host.isConnected) { e.stopPropagation(); close(); } }
    document.addEventListener('keydown', onKey, true);
    sr.querySelector('.backdrop').addEventListener('click', e => { if (e.target.classList.contains('backdrop')) close(); });
    openBatch(sr, ids || [], !!(ids && ids.length), close);
    return host;
  }

  // Small loading overlay shown while the history downloads.
  function loading() {
    const host = document.createElement('div');
    host.id = 'penmark-root';
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = html(`<style>${CSS}</style><div class="backdrop"><div class="panel small" role="dialog" aria-label="Penmark" id="box">
      <h3>Reading the edit history</h3><p>This happens in your browser. Nothing is uploaded.</p>
      <div class="progress"><div id="bar"></div></div></div></div>`);
    document.documentElement.appendChild(host);
    return {
      progress(done, total) { sr.getElementById('bar').style.width = Math.round((done / total) * 100) + '%'; },
      error(msg) {
        sr.getElementById('box').innerHTML = html(`<h3>Couldn't read this document</h3><p>${esc(msg)}</p><div class="actions"><button id="x">Close</button></div>`);
        sr.getElementById('x').onclick = () => host.remove();
      },
      close() { host.remove(); }
    };
  }

  // Shared look for the small launch buttons on Docs and Classroom pages.
  const LAUNCH_CSS = `button { all: initial; position: fixed; right: 20px; bottom: 20px; z-index: 2147483645; cursor: pointer; box-sizing: border-box;
    display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 14px 0 12px; border-radius: 8px;
    font: 500 13px ${SANS}; -webkit-font-smoothing: antialiased; color: #fff; background: ${C.ink};
    box-shadow: 0 0 0 1px rgba(0,0,0,.08), 0 1px 2px rgba(0,0,0,.16), 0 6px 18px -4px rgba(0,0,0,.22); }
    button:hover { background: #2c2c31; } button:focus-visible { outline: 2px solid ${C.ink}; outline-offset: 2px; } svg { display: block; }`;

  const api = { open, openBatchOnly, loading, renderText, buildReport, buildCertificate, fingerprint, timelineSvg, html, extractDocIds, ICON, LAUNCH_CSS };
  root.Penmark = Object.assign(root.Penmark || {}, { ui: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
