"""Builds Chrome Web Store images from the real extension running on demo documents.

Step 1 captures product shots (mock Google Docs + the real Penmark scripts).
Step 2 composes them into store-sized images with HTML templates.
Run:  python3 store/make_assets.py
"""
import json, re, time, base64
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'store' / 'images'; OUT.mkdir(parents=True, exist_ok=True)
SHOTS = ROOT / 'store' / 'shots'; SHOTS.mkdir(parents=True, exist_ok=True)
SCRIPTS = ';\n'.join((ROOT / 'src' / f).read_text() for f in ['core.js', 'fetch.js', 'ui.js', 'content.js'])
DEMO = json.loads((ROOT / 'test' / 'demo' / 'demo-docs.json').read_text())
E2E = json.loads((ROOT / 'test' / 'e2e' / 'fixtures.json').read_text())

honest = DEMO['DEMOhonest00000000000000000000001']
pasted = DEMO['DEMOpasted00000000000000000000002']
auto = E2E['AUTOdoc00000000000000000000000002']
DOCS = {
    'DEMOhonest00000000000000000000001': {**honest, 'users': honest['users']},
    'DEMOpasted00000000000000000000002': {**pasted, 'users': pasted['users']},
    # a class set for the batch view: same honest history under other students' titles
    'CLASSdoc0000000000000000000000001': {**honest, 'title': 'Maja J. — The Printing Press'},
    'CLASSdoc0000000000000000000000002': {**pasted, 'title': 'Oscar N. — What Is Climate Change?'},
    'CLASSdoc0000000000000000000000003': {**auto, 'title': 'Emil R. — Social Media and Focus', 'users': {'u3': 'Emil Rasmussen'}},
    'CLASSdoc0000000000000000000000004': {**honest, 'title': 'Sofie L. — The Printing Press'},
    'CLASSdoc0000000000000000000000005': {**honest, 'title': 'Noah K. — The Printing Press'},
    'CLASSdoc0000000000000000000000006': {**honest, 'title': 'Ida M. — The Printing Press'},
}
CLASS = [k for k in DOCS if k.startswith('CLASS')]

def page_html(d):
    return f'''<!DOCTYPE html><html><head><title>{d["title"]} - Google Docs</title>
<script>var _docs_flag_initialData={{"info_params":{{"token":"TOK"}}}};</script></head>
<body style="margin:0;background:#f8f9fa;height:100vh"></body></html>'''

def handle(route):
    url = route.request.url
    if re.search(r'/document/u/0/(#.*)?$', url):
        return route.fulfill(status=200, content_type='text/html', body='<html><body style="background:#f8f9fa"></body></html>')
    m = re.search(r'/d/([A-Za-z0-9_-]+)/(edit|revisions/tiles|revisions/load)', url)
    d = DOCS.get(m.group(1)) if m else None
    if not d: return route.fulfill(status=404, body='')
    kind = m.group(2); n = len(d['changelog'])
    if kind == 'edit':
        return route.fulfill(status=200, content_type='text/html', headers={'Content-Security-Policy': "require-trusted-types-for 'script'"}, body=page_html(d))
    if kind == 'revisions/tiles':
        users = {u: {'name': nm} for u, nm in d['users'].items()}
        return route.fulfill(status=200, body=")]}'\n" + json.dumps({'tileInfo': [{'start': 1, 'end': n}], 'userMap': users}))
    s = int(re.search(r'start=(\d+)', url).group(1)); e = int(re.search(r'end=(\d+)', url).group(1))
    return route.fulfill(status=200, body=")]}'\n" + json.dumps({'changelog': d['changelog'][s - 1:e]}))

def sr(page, js):
    return page.evaluate(f'(() => {{ const sr = document.getElementById("penmark-root").shadowRoot; {js} }})()')

def panel_shot(page, name):
    box = page.evaluate('(() => { const r = document.getElementById("penmark-root").shadowRoot.querySelector(".panel").getBoundingClientRect(); return [r.x, r.y, r.width, r.height] })()')
    page.screenshot(path=str(SHOTS / name), clip={'x': box[0], 'y': box[1], 'width': box[2], 'height': box[3]})

def capture(p, scheme='light'):
    sfx = '' if scheme == 'light' else '-dark'
    b = p.chromium.launch(channel='chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1320, 'height': 860}, device_scale_factor=2, locale='en-GB', timezone_id='Europe/Copenhagen', accept_downloads=True, color_scheme=scheme)
    ctx.route('https://docs.google.com/**', handle)
    pg = ctx.new_page()

    # A. honest essay, mid replay
    pg.goto('https://docs.google.com/document/d/DEMOhonest00000000000000000000001/edit'); pg.evaluate(SCRIPTS)
    pg.keyboard.press('Alt+Shift+R')
    pg.wait_for_function('() => document.getElementById("penmark-root") && document.getElementById("penmark-root").shadowRoot.getElementById("doc")')
    time.sleep(0.3)
    sr(pg, 'const s = sr.getElementById("scrub"); s.value = Math.round(+s.max * 0.62); s.dispatchEvent(new Event("input"))')
    time.sleep(0.3)
    panel_shot(pg, 'replay' + sfx + '.png')

    # D. proof of authorship
    with pg.expect_download() as dl:
        sr(pg, 'sr.getElementById("cert").click()')
    cert_html = Path(dl.value.path()).read_text()
    if scheme == 'light': (SHOTS / 'certificate.html').write_text(cert_html)

    # B. pasted essay, jump to the reworded paste
    pg2 = ctx.new_page()
    pg2.goto('https://docs.google.com/document/d/DEMOpasted00000000000000000000002/edit'); pg2.evaluate(SCRIPTS)
    pg2.keyboard.press('Alt+Shift+R')
    pg2.wait_for_function('() => document.getElementById("penmark-root") && document.getElementById("penmark-root").shadowRoot.getElementById("doc")')
    time.sleep(0.3)
    panel_shot(pg2, 'pasted' + sfx + '.png')

    # C. class batch check from the Docs home page
    pg3 = ctx.new_page()
    pg3.goto('https://docs.google.com/document/u/0/#penmark-batch=' + ','.join(CLASS)); pg3.evaluate(SCRIPTS)
    pg3.wait_for_function('() => { const r = document.getElementById("penmark-root"); const s = r && r.shadowRoot.querySelector("#bstatus"); return s && /Checked 6 of 6/.test(s.textContent) }', timeout=15000)
    time.sleep(0.3)
    panel_shot(pg3, 'batch' + sfx + '.png')

    # certificate page (a printed document: light only)
    if scheme != 'light':
        b.close(); return
    pg4 = b.new_page(viewport={'width': 900, 'height': 1180}, device_scale_factor=2)
    pg4.set_content(cert_html); time.sleep(0.3)
    pg4.screenshot(path=str(SHOTS / 'certificate.png'))
    b.close()

FRAME_CSS = '''
* { box-sizing: border-box; margin: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI Variable Display", "Segoe UI", system-ui, Roboto, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #18181b; }
.mark { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; letter-spacing: -.01em; }
.mark img { width: 20px; height: 20px; }
'''

def b64(path):
    return 'data:image/png;base64,' + base64.b64encode(Path(path).read_bytes()).decode()

ICON = b64(ROOT / 'icons' / 'icon128.png')

def screenshot_frame(headline, sub, shot, crop_top=0, shot_width=1120, dark=False):
    extra = '''body { background: #141416 !important; color: #ececee; } p { color: #9a9aa2 !important; }
.shot { background: #141416 !important; box-shadow: 0 0 0 1px rgba(255,255,255,.1), 0 24px 60px -20px rgba(0,0,0,.6) !important; }
.mark img { box-shadow: 0 0 0 1px rgba(255,255,255,.14); }''' if dark else ''
    return f'''<html><head><style>{FRAME_CSS}
body {{ width: 1280px; height: 800px; overflow: hidden; background: #fafaf9; position: relative; }}
.copy {{ position: absolute; left: 80px; top: 64px; right: 80px; display: flex; justify-content: space-between; align-items: flex-end; }}
h1 {{ font-size: 38px; line-height: 1.15; font-weight: 600; letter-spacing: -.025em; max-width: 780px; }}
p {{ margin-top: 12px; font-size: 18px; line-height: 1.5; color: #6b6b73; max-width: 720px; }}
.shot {{ position: absolute; left: 50%; transform: translateX(-50%); top: 236px; width: {shot_width}px; border-radius: 10px 10px 0 0; overflow: hidden;
  box-shadow: 0 0 0 1px rgba(0,0,0,.07), 0 24px 60px -20px rgba(0,0,0,.25); background: #fff; height: 600px; }}
.shot img {{ width: 100%; display: block; margin-top: -{crop_top}px; }}
{extra}
</style></head><body>
<div class="copy"><div><h1>{headline}</h1><p>{sub}</p></div><div class="mark"><img src="{ICON}">Penmark</div></div>
<div class="shot"><img src="{b64(SHOTS / shot)}"></div></body></html>'''

def compose(p):
    b = p.chromium.launch(channel='chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800}, device_scale_factor=1)
    frames = [
        ('1-replay.png', 'Watch any Google Doc being written.', 'Replay every edit in order, with long pauses skipped. Free, and nothing leaves your browser.', 'replay.png', 0, 1120),
        ('2-pastes.png', 'See what was pasted, and what changed.', 'Pasted text is marked in red, with how much of it survived. Findings link straight to the moment in the replay.', 'pasted.png', 0, 1120),
        ('3-class.png', 'Check a whole class in one click.', 'Send every Google Doc from a Classroom assignment to Penmark and get them back sorted, most unusual first.', 'batch.png', 0, 1120),
        ('4-proof.png', 'Students can prove they wrote it.', 'A one-page proof of authorship with the writing timeline, honest findings and a fingerprint of the final text.', 'certificate.png', 0, 760),
        ('5-private.png', 'Private by design. No account.', 'The revision history is read inside your browser. Nothing is uploaded, and there is no limit on documents. Light and dark mode.', 'pasted-dark.png', 0, 1120, True),
    ]
    for name, h, s, shot, crop, w, *dk in frames:
        pg.set_content(screenshot_frame(h, s, shot, crop, w, bool(dk and dk[0]))); time.sleep(0.2)
        pg.screenshot(path=str(OUT / name))

    # small promo tile 440x280
    pg.set_viewport_size({'width': 440, 'height': 280})
    pg.set_content(f'''<html><head><style>{FRAME_CSS}
body {{ width: 440px; height: 280px; background: #18181b; color: #fff; padding: 36px; display: flex; flex-direction: column; justify-content: space-between; }}
.mark {{ font-size: 15px; }} .mark img {{ width: 24px; height: 24px; border-radius: 5px; box-shadow: 0 0 0 1px rgba(255,255,255,.12); }}
h1 {{ font-size: 30px; line-height: 1.15; font-weight: 600; letter-spacing: -.025em; }}
p {{ margin-top: 10px; font-size: 14px; color: #a1a1aa; }}
</style></head><body><div class="mark"><img src="{ICON}">Penmark</div>
<div><h1>Writing replay<br>for Google Docs</h1><p>Free. No account. Nothing uploaded.</p></div></body></html>''')
    time.sleep(0.2); pg.screenshot(path=str(OUT / 'promo-small-440x280.png'))

    # marquee 1400x560
    pg.set_viewport_size({'width': 1400, 'height': 560})
    pg.set_content(f'''<html><head><style>{FRAME_CSS}
body {{ width: 1400px; height: 560px; overflow: hidden; background: #fafaf9; position: relative; }}
.copy {{ position: absolute; left: 88px; top: 0; bottom: 0; width: 470px; display: flex; flex-direction: column; justify-content: center; gap: 22px; }}
h1 {{ font-size: 46px; line-height: 1.1; font-weight: 600; letter-spacing: -.03em; }}
p {{ font-size: 18px; line-height: 1.5; color: #6b6b73; }}
.shot {{ position: absolute; left: 620px; top: 70px; width: 900px; border-radius: 10px; overflow: hidden; box-shadow: 0 0 0 1px rgba(0,0,0,.07), 0 24px 60px -20px rgba(0,0,0,.25); }}
.shot img {{ width: 100%; display: block; }}
</style></head><body><div class="copy"><div class="mark"><img src="{ICON}">Penmark</div>
<h1>See how any Google Doc was written.</h1><p>Replay the writing, spot pasted and reworded text, and check a whole class at once. Free, and private by design.</p></div>
<div class="shot"><img src="{b64(SHOTS / 'replay.png')}"></div></body></html>''')
    time.sleep(0.2); pg.screenshot(path=str(OUT / 'marquee-1400x560.png'))
    b.close()

if __name__ == '__main__':
    with sync_playwright() as p:
        capture(p)
        capture(p, 'dark')
        compose(p)
    for f in sorted(OUT.iterdir()): print(f.name)
