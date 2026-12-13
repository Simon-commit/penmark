"""Builds the store promo video (1920x1080, 30 fps, silent) from the real extension on demo documents.

Each scene is filmed in a frame with a caption above the Penmark panel, then encoded to its own
file with a fade from and to the background; the files are joined without re-encoding.
Run:  python3 store/make_video.py   (after store/make_assets.py, which makes the certificate)
"""
import subprocess, shutil, time, base64, math
from pathlib import Path
from playwright.sync_api import sync_playwright
import make_assets as A

ROOT = A.ROOT
WORK = ROOT / 'store' / 'video-work'
OUT = ROOT / 'store' / 'penmark-promo.mp4'
FPS = 30
BG = '#fafaf9'
ICON = A.ICON

FRAME = '''
<div id="pm-frame">
  <div class="cap"><div><div class="top"><img src="ICON">Penmark</div><h1></h1><p></p></div><div class="mark"><img src="ICON">Penmark</div></div>
  <div class="stage"><img class="still" alt=""></div>
</div>
<style>
#pm-frame { position: fixed; inset: 0; z-index: 2147483646; background: BG;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI Variable Display", "Segoe UI", system-ui, Roboto, Arial, sans-serif;
  -webkit-font-smoothing: antialiased; color: #18181b; }
#pm-frame * { box-sizing: border-box; margin: 0; }
#pm-frame .cap { position: absolute; left: 64px; right: 64px; top: 46px; display: flex; justify-content: space-between; align-items: flex-end; }
#pm-frame h1 { font-size: 34px; line-height: 1.15; font-weight: 600; letter-spacing: -.025em; }
#pm-frame p { margin-top: 10px; font-size: 17px; line-height: 1.5; color: #6b6b73; }
#pm-frame .mark { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; }
#pm-frame .mark img { width: 20px; height: 20px; }
#pm-frame .stage { position: absolute; left: 64px; right: 64px; top: 172px; height: 600px; border-radius: 10px 10px 0 0; overflow: hidden;
  box-shadow: 0 0 0 1px rgba(0,0,0,.07), 0 24px 60px -20px rgba(0,0,0,.25); background: #fff; display: none; }
#pm-frame .stage.on { display: block; }
#pm-frame .stage img { width: 100%; display: block; }
#pm-frame .stage.narrow { left: 50%; right: auto; width: 700px; transform: translateX(-50%); }
#pm-frame.center .cap { top: 0; bottom: 0; left: 0; right: 0; flex-direction: column; justify-content: center; align-items: center; text-align: center; gap: 0; }
#pm-frame.center .mark { display: none; }
#pm-frame .top { display: none; }
#pm-frame.center .top { display: flex; align-items: center; justify-content: center; gap: 10px; font-size: 18px; font-weight: 600; margin-bottom: 26px; }
#pm-frame.center .top img { width: 30px; height: 30px; }
#pm-frame.center h1 { font-size: 52px; }
#pm-frame.center p { font-size: 20px; margin-top: 14px; }
#penmark-root { position: fixed !important; left: 64px; right: 64px; top: 172px; height: 660px; z-index: 2147483647 !important;
  transform: translateZ(0); border-radius: 10px 10px 0 0; overflow: hidden; box-shadow: 0 0 0 1px rgba(0,0,0,.07), 0 24px 60px -20px rgba(0,0,0,.25); }
</style>'''.replace('BG', BG).replace('ICON', ICON)

PANEL_FIX = '.backdrop{background:transparent!important}.panel{width:100%!important;height:100%!important;border-radius:0!important;box-shadow:none!important}'

def setup(page, h1, p, center=False):
    page.evaluate('''([html, h1, p, center, fix]) => {
      const T = window.__pmTT || (window.__pmTT = window.trustedTypes ? trustedTypes.createPolicy('pm-video', {createHTML: x => x}) : {createHTML: x => x}); let f = document.getElementById('pm-frame');
      if (!f) { document.body.insertAdjacentHTML('beforeend', T.createHTML(html)); f = document.getElementById('pm-frame'); }
      f.querySelector('h1').innerHTML = T.createHTML(h1); f.querySelector('p').textContent = p;
      f.classList.toggle('center', center);
      const r = document.getElementById('penmark-root');
      if (r && r.shadowRoot && !r.shadowRoot.getElementById('pm-fix')) {
        const s = document.createElement('style'); s.id = 'pm-fix'; s.textContent = fix;
        r.shadowRoot.appendChild(s);
      }
    }''', [FRAME, h1, p, center, PANEL_FIX])
    page.evaluate('() => { const r = document.getElementById("penmark-root"); if (r) r.shadowRoot.querySelector(".panel") && window.dispatchEvent(new Event("resize")) }')
    settle(page)

def settle(page):
    page.evaluate('() => Promise.all([...document.querySelectorAll("#pm-frame img")].map(i => i.decode().catch(() => {})))')
    time.sleep(0.15)

def still(page, src, narrow=False):
    page.evaluate('([src, narrow]) => { const s = document.querySelector("#pm-frame .stage"); s.classList.add("on"); s.classList.toggle("narrow", narrow); s.querySelector("img").src = src; }', [src, narrow])

def open_panel(page, doc):
    page.goto(f'https://docs.google.com/document/d/{doc}/edit'); page.evaluate(A.SCRIPTS)
    page.keyboard.press('Alt+Shift+R')
    page.wait_for_function('() => document.getElementById("penmark-root") && document.getElementById("penmark-root").shadowRoot.getElementById("doc")')
    time.sleep(0.3)

def seek(page, frac):
    A.sr(page, f'const s = sr.getElementById("scrub"); s.value = Math.round(+s.max * {frac}); s.dispatchEvent(new Event("input"))')

def ease(x):  # ease in-out
    return 0.5 - 0.5 * math.cos(math.pi * max(0, min(1, x)))

PREVIEW = __import__('os').environ.get('PREVIEW')

def film(page, name, seconds, on_frame=None):
    d = WORK / name; shutil.rmtree(d, ignore_errors=True); d.mkdir(parents=True)
    n = round(seconds * FPS)
    for i in range(n):
        if PREVIEW and n > 1 and i not in (round(n * .15), round(n * .5), n - 1): continue
        if on_frame: on_frame(i / FPS)
        page.screenshot(path=str(d / f'{i:04d}.jpg'), type='jpeg', quality=92)
    return d, seconds

def encode(name, frames_dir, seconds, held=False):
    tmp = WORK / f'{name}.tmp.mp4'; fin = WORK / f'{name}.mp4'
    fade = f'fade=in:st=0:d=0.3:color={BG},fade=out:st={seconds - 0.3:.2f}:d=0.3:color={BG}'
    if held:
        src = ['-framerate', str(FPS), '-i', str(frames_dir / '0000.jpg')]
        vf = f'scale=1920:1080,format=yuv420p,loop=-1:1,trim=duration={seconds},{fade}'
    else:
        src = ['-framerate', str(FPS), '-i', str(frames_dir / '%04d.jpg')]
        vf = f'scale=1920:1080,format=yuv420p,{fade}'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *src, '-vf', vf, '-r', str(FPS), '-c:v', 'libx264', '-crf', '18',
                    '-preset', 'veryfast', '-pix_fmt', 'yuv420p', str(tmp)], check=True)
    tmp.rename(fin)
    return fin

def main():
    WORK.mkdir(parents=True, exist_ok=True)
    cert = 'data:image/png;base64,' + base64.b64encode((A.SHOTS / 'certificate.png').read_bytes()).decode()
    scenes = []
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1.5, locale='en-GB',
                            timezone_id='Europe/Copenhagen', color_scheme='light')
        ctx.route('https://docs.google.com/**', A.handle)
        pg = ctx.new_page()

        # 1. title
        pg.goto('https://docs.google.com/document/u/0/')
        setup(pg, 'See how any Google Doc was written.', 'Writing replay for teachers and students. Free.', center=True)
        scenes.append(('1-title', *film(pg, '1-title', 1 / FPS), 3.5, True))

        # 2. replay the honest essay from the first keystroke
        open_panel(pg, 'DEMOhonest00000000000000000000001')
        setup(pg, 'Watch every edit, in order.', 'Replay any Google Doc you can edit, with long pauses skipped.')
        seek(pg, 0)
        scenes.append(('2-replay', *film(pg, '2-replay', 6.0, lambda t: seek(pg, ease((t - 0.35) / 5.2))), None, False))

        # 3. pasted and reworded essay
        open_panel(pg, 'DEMOpasted00000000000000000000002')
        setup(pg, 'See what was pasted, and what was reworded.', 'Pasted text is marked in the draft. Each finding links to its moment in the replay.')
        scenes.append(('3-pastes', *film(pg, '3-pastes', 5.2, lambda t: seek(pg, 0.15 + 0.85 * ease((t - 0.35) / 4.3))), None, False))

        # 4. a whole class
        pg.goto('https://docs.google.com/document/u/0/#penmark-batch=' + ','.join(A.CLASS)); pg.evaluate(A.SCRIPTS)
        pg.wait_for_function('() => { const r = document.getElementById("penmark-root"); const s = r && r.shadowRoot.querySelector("#bstatus"); return s && /Checked 6 of 6/.test(s.textContent) }', timeout=15000)
        setup(pg, 'Check a whole class in one click.', 'Every document from a Google Classroom assignment, sorted with the most unusual first.')
        A.sr(pg, 'const t = sr.querySelector("table"); if (t) t.scrollIntoView({block: "start"}); const sc = t && t.closest("[class]"); ')
        time.sleep(0.3)
        scenes.append(('4-class', *film(pg, '4-class', 1 / FPS), 2.6, True))

        # 5. proof of authorship
        pg.goto('https://docs.google.com/document/u/0/')
        setup(pg, 'Students can prove they wrote it.', 'A one-page proof of authorship, with the writing timeline and every finding.')
        still(pg, cert, narrow=True); settle(pg)
        scenes.append(('5-proof', *film(pg, '5-proof', 1 / FPS), 2.8, True))

        # 6. end card
        pg.goto('https://docs.google.com/document/u/0/')
        setup(pg, 'Penmark', 'Free. No account. Nothing leaves your browser.', center=True)
        pg.evaluate('() => { const T = window.__pmTT || (window.__pmTT = window.trustedTypes ? trustedTypes.createPolicy("pm-video", {createHTML: x => x}) : {createHTML: x => x}); const f = document.getElementById("pm-frame"); f.querySelector(".top").style.display = "none"; f.querySelector("h1").insertAdjacentHTML("afterbegin", T.createHTML(`<img src="${document.querySelector("#pm-frame .mark img").src}" style="width:64px;height:64px;display:block;margin:0 auto 22px">`)); f.querySelector(".cap > div").insertAdjacentHTML("beforeend", T.createHTML("<p style=\\"margin-top:28px;font-size:16px;color:#9b9ba3\\">Writing Replay &amp; Revision History for Google Docs &middot; Chrome Web Store</p>")) }')
        settle(pg)
        scenes.append(('6-end', *film(pg, '6-end', 1 / FPS), 5.4, True))
        b.close()

    if PREVIEW: return
    files = []
    for name, d, filmed, held_for, held in scenes:
        files.append(encode(name, d, held_for if held else filmed, held))
    lst = WORK / 'list.txt'
    lst.write_text(''.join(f"file '{f}'\n" for f in files))
    tmp = WORK / 'promo.tmp.mp4'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy', '-movflags', '+faststart', str(tmp)], check=True)
    vo = WORK / 'vo.mp3'
    if vo.exists():  # voiceover, starting 0.4 s in
        silent = WORK / 'promo-silent.mp4'; tmp.rename(silent)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(silent), '-i', str(vo), '-map', '0:v', '-map', '1:a',
                        '-af', 'adelay=400:all=1,apad', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', str(tmp)], check=True)
    tmp.rename(OUT)
    print(OUT)

if __name__ == '__main__':
    main()
