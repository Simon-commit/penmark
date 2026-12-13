"""End-to-end test: the real Penmark scripts in Chrome against a mock Google Docs."""
import json, re, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

EXT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent / 'out'; OUT.mkdir(exist_ok=True)
DOCS = json.loads((Path(__file__).resolve().parent / 'fixtures.json').read_text())
DEMO = json.loads((Path(__file__).resolve().parents[1] / 'demo' / 'demo-docs.json').read_text())
for _id, _d in DEMO.items():
    DOCS[_id] = {'title': _d['title'], 'changelog': _d['changelog'], 'users': _d['users']}
DOC_SCRIPTS = ';\n'.join((EXT / 'src' / f).read_text() for f in ['core.js', 'fetch.js', 'ui.js', 'content.js'])
CLASSROOM_SCRIPT = (EXT / 'src' / 'classroom.js').read_text()
CSP = "require-trusted-types-for 'script'"  # Google Docs enforces Trusted Types
results = []

def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail and not ok else ''))

def doc_page(doc_id):
    d = DOCS[doc_id]
    return f'''<!DOCTYPE html><html><head><title>{d["title"]} - Google Docs</title>
<script>var _docs_flag_initialData={{"info_params":{{"includes_info_params":true,"token":"TOK_{doc_id[:4]}"}}}};</script></head>
<body style="margin:0;background:#f8f9fa;font:14px Arial"><div style="width:800px;margin:40px auto;background:#fff;min-height:900px;padding:60px">(mock Google Docs page for {d["title"]})</div></body></html>'''

requests_seen = []
def handle(route):
    url = route.request.url
    requests_seen.append(url)
    if re.search(r'/document/u/0/(#.*)?$', url):
        return route.fulfill(status=200, content_type='text/html', headers={'Content-Security-Policy': CSP},
                             body='<html><head><title>Google Docs</title></head><body>(mock Docs home)</body></html>')
    m = re.search(r'/document/(?:u/\d+/)?d/([A-Za-z0-9_-]+)/(edit|revisions/tiles|revisions/load)', url)
    if not m:
        return route.fulfill(status=404, body='not found')
    doc_id, kind = m.group(1), m.group(2)
    d = DOCS.get(doc_id)
    if d is None:
        return route.fulfill(status=403, body='forbidden')
    if kind == 'edit':
        return route.fulfill(status=200, content_type='text/html', headers={'Content-Security-Policy': CSP}, body=doc_page(doc_id))
    tok = re.search(r'token=([^&]+)', url)
    if not tok or tok.group(1) != f'TOK_{doc_id[:4]}':
        return route.fulfill(status=401, body='bad token')
    n = len(d['changelog'])
    if kind == 'revisions/tiles':
        users = {u: {'name': nm, 'color': '#26A69A'} for u, nm in d['users'].items()}
        tiles = [{'start': s, 'end': min(n, s + 99)} for s in range(1, n + 1, 100)]
        return route.fulfill(status=200, body=")]}'\n" + json.dumps({'tileInfo': tiles, 'userMap': users, 'firstRev': 1}))
    s = int(re.search(r'start=(\d+)', url).group(1)); e = int(re.search(r'end=(\d+)', url).group(1))
    return route.fulfill(status=200, body=")]}'\n" + json.dumps({'chunkedSnapshot': [], 'changelog': d['changelog'][s - 1:e]}))

def classroom(route):
    links = ''.join(f'<p><a href="https://docs.google.com/document/d/{i}/edit?usp=classroom">Student work {k}</a></p>' for k, i in enumerate(list(DOCS)[:4]))
    route.fulfill(status=200, content_type='text/html', body=f'<html><head><title>Classroom</title></head><body><h1>Essay assignment</h1>{links}</body></html>')

def open_doc(page, doc_id, hash_=''):
    page.goto(f'https://docs.google.com/document/d/{doc_id}/edit{hash_}')
    page.evaluate(DOC_SCRIPTS)

def sr(page, js):
    return page.evaluate(f'(() => {{ const sr = document.getElementById("penmark-root").shadowRoot; {js} }})()')

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True, locale='en-GB', timezone_id='Europe/Copenhagen')
    ctx.route('https://docs.google.com/**', handle)
    ctx.route('https://classroom.google.com/**', classroom)
    page = ctx.new_page()
    errors = []

    # 1. Trusted Types really is enforced on the mock page
    page.goto('https://docs.google.com/document/d/ESSAYdoc0000000000000000000000001/edit')
    blocked = page.evaluate("(() => { try { document.body.innerHTML = '<b>x</b>'; return false } catch (e) { return true } })()")
    check('mock page enforces Trusted Types like Google Docs', blocked)
    # from here on, any Trusted Types violation or script error is a real bug
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and '403' not in m.text and errors.append(m.text))

    # 2. open the essay
    open_doc(page, 'ESSAYdoc0000000000000000000000001')
    page.screenshot(path=str(OUT / '0-launch-button.png'), clip={'x': 1140, 'y': 780, 'width': 300, 'height': 120})
    page.locator('#penmark-launch').locator('button').click()
    page.wait_for_function('() => document.getElementById("penmark-root") && document.getElementById("penmark-root").shadowRoot.getElementById("doc")', timeout=10000)
    time.sleep(0.4)
    page.screenshot(path=str(OUT / '1-essay-panel.png'))
    flags = sr(page, 'return [...sr.querySelectorAll(".flag b")].map(b => b.textContent)')
    check('essay: reworded paste flagged', any('reworded' in f for f in flags), flags)
    check('essay: two editors reported', any('2 people' in f for f in flags), flags)
    check('essay: not flagged as auto-typed', not any('almost no corrections' in f for f in flags), flags)
    sessions = sr(page, 'return sr.querySelectorAll("[data-before]").length')
    check('essay: two writing sessions listed', sessions == 2, sessions)
    kept = sr(page, 'return sr.querySelector(".kept") && sr.querySelector(".kept").textContent')
    check('essay: paste shows how much was kept', kept and 'kept' in kept and kept != '100% kept', kept)
    names = sr(page, 'return [...sr.querySelectorAll(".person span:first-child")].map(s => s.textContent)')
    check('essay: editor names from Google shown', 'Ann Larsen' in names and 'Ms Holm (teacher)' in names, names)

    # 3. "Show me" on the reworded flag jumps right after the paste
    sr(page, 'sr.querySelector(".flag button.link[data-jump]").click()')
    time.sleep(0.3)
    st = sr(page, 'return { time: sr.getElementById("time").textContent, cur: !!sr.querySelector(".doc .cur"), pasted: !!sr.querySelector(".doc .p"), prev: sr.getElementById("prevPaste").disabled, next: sr.getElementById("nextPaste").disabled }')
    page.screenshot(path=str(OUT / '2-show-me-paste.png'))
    both = sr(page, 'return !!sr.querySelector(".doc .p.cur")')
    check('jumped-to paste keeps its red paste marking', both)
    check('"Show me" jumps to the paste and highlights it', st['cur'] and not st['next'] is None, st)

    # 4. replay from start plays forward in time
    sr(page, 'sr.getElementById("speed").value = "256"')
    page.keyboard.press('Home')
    sr(page, 'sr.getElementById("scrub").value = 0; sr.getElementById("scrub").dispatchEvent(new Event("input"))')
    t0 = sr(page, 'const d = sr.getElementById("doc"); return d.querySelector(".empty") ? 0 : d.textContent.length')
    page.keyboard.press(' ')
    time.sleep(1.2)
    playing = sr(page, 'return sr.getElementById("play").textContent')
    t1 = sr(page, 'return sr.getElementById("doc").textContent.length')
    page.screenshot(path=str(OUT / '3-replaying.png'))
    check('Space starts replay and text grows', t0 == 0 and t1 > 50 and 'Pause' in playing, (t0, t1, playing))
    page.keyboard.press(' ')
    time.sleep(0.2)
    paused_at = sr(page, 'return sr.getElementById("time").textContent')
    time.sleep(0.5)
    check('Space pauses replay', paused_at == sr(page, 'return sr.getElementById("time").textContent'))
    before = sr(page, 'return +sr.getElementById("time").textContent.match(/Edit ([\\d,.]+)/)[1].replace(/[,.]/g, "")')
    page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowLeft')
    after = sr(page, 'return +sr.getElementById("time").textContent.match(/Edit ([\\d,.]+)/)[1].replace(/[,.]/g, "")')
    check('Arrow keys step one edit at a time', after == before + 1, (before, after))

    # 5. chart hover shows a time, click seeks
    box = page.evaluate('(() => { const c = document.getElementById("penmark-root").shadowRoot.getElementById("chart").getBoundingClientRect(); return [c.x, c.y, c.width, c.height] })()')
    page.mouse.move(box[0] + box[2] * 0.75, box[1] + box[3] / 2)
    time.sleep(0.2)
    tip = sr(page, 'const t = sr.getElementById("tip"); return t.style.display + "|" + t.textContent')
    page.screenshot(path=str(OUT / '4-chart-hover.png'))
    check('chart hover shows the date and time', tip.startswith('block|') and '2026' in tip, tip)
    page.mouse.click(box[0] + box[2] * 0.25, box[1] + box[3] / 2)
    edit_q = sr(page, 'return +sr.getElementById("time").textContent.match(/Edit ([\\d,.]+)/)[1].replace(/[,.]/g, "")')
    check('chart click seeks to that point', 50 < edit_q < 600, edit_q)

    # 6. report download
    with page.expect_download() as dl:
        sr(page, 'sr.getElementById("report").click()')
    path = OUT / dl.value.suggested_filename
    dl.value.save_as(str(path))
    rep = path.read_text()
    rpage = ctx.new_page(); rpage.set_viewport_size({'width': 1100, 'height': 1400})
    rpage.set_content(rep); rpage.screenshot(path=str(OUT / '8-report.png'), full_page=False); rpage.close()
    check('report downloads with sessions, pastes and flags', 'Writing sessions' in rep and 'kept' in rep and 'reworded' in rep, dl.value.suggested_filename)

    # 6b. proof of authorship
    with page.expect_download() as dl3:
        sr(page, 'sr.getElementById("cert").click()')
    cert = Path(dl3.value.path()).read_text()
    check('proof of authorship downloads with statement, fingerprint and link',
          'Proof of authorship' in cert and re.search(r'[0-9a-f]{64}', cert) and 'docs.google.com/document/d/ESSAYdoc' in cert and 'wrote this document' in cert,
          dl3.value.suggested_filename)

    # 7. batch check of 4 docs, one without access
    sr(page, 'sr.getElementById("batch").click()')
    links = '\n'.join(f'Student {k}: https://docs.google.com/document/d/{i}/edit?usp=sharing' for k, i in enumerate(list(DOCS)[:4])) + '\nhttps://docs.google.com/document/d/ESSAYdoc0000000000000000000000001/edit'
    page.evaluate('(t) => { const ta = document.getElementById("penmark-root").shadowRoot.querySelector("#blinks"); ta.value = t; }', links)
    sr(page, 'sr.querySelector("#brun").click()')
    page.wait_for_function('() => /Checked 4 of 4/.test(document.getElementById("penmark-root").shadowRoot.querySelector("#bstatus").textContent)', timeout=15000)
    time.sleep(0.3)
    page.screenshot(path=str(OUT / '5-batch.png'))
    rows = sr(page, 'return [...sr.querySelectorAll("#bresults tbody tr")].map(r => r.innerText.replace(/\\s+/g, " ").trim())')
    check('batch: 4 unique docs checked (duplicate link ignored)', len(rows) == 4, rows)
    check('batch: auto-typed doc ranked first', rows and rows[0].startswith('Social media essay'), rows)
    check('batch: no-access doc explained, not crashed', any('No access' in r for r in rows), rows)
    check('batch: titles read from each doc', any(r.startswith('Penmark test') for r in rows), rows)
    with page.expect_download() as dl2:
        sr(page, 'sr.querySelector("#bcsv").click()')
    csv = Path(dl2.value.path()).read_text(encoding='utf-8-sig')
    check('batch: CSV export has a row per doc', csv.count('\n') == 4 and 'Social media essay' in csv, csv[:200])
    page.keyboard.press('Escape')
    check('Esc closes the batch view first', sr(page, 'return !sr.querySelector(".batch")'))
    page.keyboard.press('Escape')
    check('Esc closes the panel', page.evaluate('!document.getElementById("penmark-root")'))

    # 8. Classroom button hands every doc to the batch checker
    cpage = ctx.new_page()
    cpage.goto('https://classroom.google.com/c/abc/a/def/submissions')
    cpage.evaluate(CLASSROOM_SCRIPT)
    time.sleep(0.3)
    label = cpage.evaluate('(() => { const h = [...document.documentElement.children].find(e => e.shadowRoot); return h.shadowRoot.querySelector("button").textContent })()')
    check('Classroom page shows "Check 4 documents" button', label == 'Check 4 documents', label)
    with ctx.expect_page() as newp:
        cpage.evaluate('(() => { const h = [...document.documentElement.children].find(e => e.shadowRoot); h.shadowRoot.querySelector("button").click() })()')
    target = newp.value
    target.wait_for_load_state()
    check('Classroom button opens Docs home with the list', '/document/u/0/#penmark-batch=' in target.url and target.url.count(',') == 3, target.url)
    hash_url = target.url
    target.close()

    # 9. that link opens the batch checker and runs it automatically
    page2 = ctx.new_page()
    page2.on('pageerror', lambda e: errors.append(str(e)))
    page2.goto(hash_url)
    page2.evaluate(DOC_SCRIPTS)
    label2 = page2.evaluate('document.getElementById("penmark-launch").shadowRoot.querySelector("button").textContent')
    check('Docs home shows "Check several docs" button', label2 == 'Check several docs', label2)
    page2.wait_for_function('() => { const r = document.getElementById("penmark-root"); const s = r && r.shadowRoot.querySelector("#bstatus"); return s && /Checked 4 of 4/.test(s.textContent) }', timeout=15000)
    check('batch link auto-runs and cleans the address bar', '#penmark-batch' not in page2.url, page2.url)
    page2.screenshot(path=str(OUT / '6-classroom-batch.png'))
    rows2 = page2.evaluate('document.getElementById("penmark-root").shadowRoot.querySelectorAll("#bresults tbody tr").length')
    check('home-page batch checks all 4 docs', rows2 == 4, rows2)
    page2.keyboard.press('Escape')
    check('Esc closes the home-page batch view', page2.evaluate('!document.getElementById("penmark-root")'))

    # 10. the live Google history still rebuilds exactly in the browser
    page3 = ctx.new_page()
    open_doc(page3, 'LIVEdoc00000000000000000000000003')
    page3.keyboard.press('Alt+Shift+R')
    page3.wait_for_function('() => { const r = document.getElementById("penmark-root"); return r && r.shadowRoot.getElementById("doc") }', timeout=10000)
    time.sleep(0.3)
    txt = page3.evaluate('document.getElementById("penmark-root").shadowRoot.getElementById("doc").textContent')
    check('Alt+Shift+R opens; real history text is exact', txt == json.load(open(EXT / 'test' / 'fixture-live.json'))['expectedText'], txt[:80])
    page3.screenshot(path=str(OUT / '7-live-doc.png'))

    hidden = page3.evaluate('(() => { const b = document.getElementById("penmark-launch"); return b.style.display })()')
    check('launch button hidden while panel is open', hidden == 'none', hidden)
    # 11. realistic demo essays behave as a teacher would expect
    page4 = ctx.new_page()
    page4.on('pageerror', lambda e: errors.append(str(e)))
    open_doc(page4, 'DEMOhonest00000000000000000000001')
    page4.keyboard.press('Alt+Shift+R')
    page4.wait_for_function('() => { const r = document.getElementById("penmark-root"); return r && r.shadowRoot.getElementById("doc") }', timeout=10000)
    f4 = page4.evaluate('[...document.getElementById("penmark-root").shadowRoot.querySelectorAll(".flag b")].map(b => b.textContent)')
    check('honest demo essay shows "Nothing unusual"', f4 == ['Nothing unusual'], f4)
    # review request: hidden for the first two openings, shown on the third, snoozed by "Not now"
    FAKE_CHROME = '''window.chrome = window.chrome || {}; (() => { const store = {};
      window.__pmStore = store;
      window.chrome.runtime = { id: 'penmarkextensionidforteststhirty' };
      window.chrome.storage = { local: {
        get: async keys => Object.fromEntries(keys.filter(k => k in store).map(k => [k, store[k]])),
        set: async o => { Object.assign(store, o); } } }; })();'''
    pr = ctx.new_page()
    pr.on('pageerror', lambda e: errors.append(str(e)))
    pr.goto('https://docs.google.com/document/d/LIVEdoc00000000000000000000000003/edit')
    pr.evaluate(FAKE_CHROME); pr.evaluate(DOC_SCRIPTS)
    seen = []
    for i in range(3):
        pr.keyboard.press('Alt+Shift+R')
        pr.wait_for_function('() => { const r = document.getElementById("penmark-root"); return r && r.shadowRoot.getElementById("doc") }', timeout=10000)
        pr.wait_for_timeout(200)
        seen.append(pr.evaluate('!document.getElementById("penmark-root").shadowRoot.getElementById("ask").hidden'))
        if i < 2: pr.keyboard.press('Escape'); pr.wait_for_timeout(100)
    check('review request appears only on the third opening', seen == [False, False, True], seen)
    href = pr.evaluate('document.getElementById("penmark-root").shadowRoot.getElementById("askGo").href')
    check('review link points at this extension\'s store reviews', href == 'https://chromewebstore.google.com/detail/penmarkextensionidforteststhirty/reviews', href)
    pr.evaluate('document.getElementById("penmark-root").shadowRoot.getElementById("askLater").click()')
    pr.wait_for_timeout(100)
    st = pr.evaluate('({ hidden: document.getElementById("penmark-root").shadowRoot.getElementById("ask").hidden, store: window.__pmStore })')
    check('"Not now" hides it and snoozes for 10 openings', st['hidden'] and st['store'].get('pmAskAt') == 13, st)
    pr.screenshot(path=str(OUT / '9-review-request.png'))
    pr.close()

    # tables must stay readable in dark mode even on quirks-mode pages (no doctype)
    dk = browser.new_context(color_scheme='dark', viewport={'width': 1200, 'height': 800})
    dk.route('https://docs.google.com/**', handle)
    pq = dk.new_page()
    pq.goto('https://docs.google.com/document/u/0/#penmark-batch=LIVEdoc00000000000000000000000003'); pq.evaluate(DOC_SCRIPTS)
    pq.wait_for_function('() => { const r = document.getElementById("penmark-root"); const s = r && r.shadowRoot.querySelector("#bstatus"); return s && /Checked 1 of 1/.test(s.textContent) }', timeout=10000)
    td_color = pq.evaluate('getComputedStyle(document.getElementById("penmark-root").shadowRoot.querySelector("#bresults td")).color')
    check('dark mode: batch table text is light on a quirks-mode page', td_color == 'rgb(236, 236, 238)', td_color)
    dk.close()
    check('no JavaScript errors on any page', not errors, errors[:3])
    browser.close()

failed = [r for r in results if not r[1]]
print(f'\n{len(results) - len(failed)} passed, {len(failed)} failed')
sys.exit(1 if failed else 0)
