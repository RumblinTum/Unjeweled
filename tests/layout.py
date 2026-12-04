# Real-browser layout check (headless Chrome via Playwright).
# Loads index.html at phone/tablet sizes in Classic and Candy Saga and checks that nothing
# overflows the screen and the board stays a usable size.
# usage: python3 layout.py [path/to/index.html] [--safe TOP,BOTTOM] [--shots DIR]
import sys,os,pathlib,argparse
from playwright.sync_api import sync_playwright
ap=argparse.ArgumentParser()
ap.add_argument('html',nargs='?',default=str(pathlib.Path(__file__).resolve().parent.parent/'index.html'))
ap.add_argument('--safe',default='0,0',help='simulate iPhone safe-area insets in px, e.g. 59,34')
ap.add_argument('--shots')
a=ap.parse_args()
top,bottom=(int(x) for x in a.safe.split(','))
SIZES=[(320,568,'iPhone SE 1st'),(375,667,'iPhone SE'),(390,844,'iPhone 14'),(430,932,'iPhone Pro Max'),
       (360,740,'Android'),(768,1024,'iPad'),(844,390,'iPhone landscape')]
html=pathlib.Path(a.html).read_text()
if top or bottom:
    # Chrome has no notch, so swap env() for fixed numbers to see what an iPhone home-screen app gets
    html=html.replace('env(safe-area-inset-top)',f'{top}px').replace('env(safe-area-inset-bottom)',f'{bottom}px')
tmp=pathlib.Path(a.html).resolve().parent/'.layout-test.html'
tmp.write_text(html)
fails=0
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w,h,name in SIZES:
        for mode in ['classic','saga']:
            pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=w<700)
            errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
            pg.goto(tmp.as_uri());pg.wait_for_timeout(150)
            pg.evaluate(f"enterMode('{mode}');closeModals()");pg.wait_for_timeout(700)
            m=pg.evaluate("""()=>{const r=e=>document.querySelector(e).getBoundingClientRect();
              const btns=[...document.querySelectorAll('.btns button')].filter(b=>b.getClientRects().length).map(b=>b.getBoundingClientRect());
              return {sh:document.documentElement.scrollHeight,sw:document.documentElement.scrollWidth,board:r('#board').width,
                btnBottom:Math.max(...btns.map(b=>b.bottom)),minBtn:Math.min(...btns.map(b=>Math.min(b.width,b.height))),h1Top:r('h1').top}}""")
            ok=m['sh']<=h+1 and m['sw']<=w+1 and m['btnBottom']<=h-bottom+1 and m['h1Top']>=top-1 and m['board']>=(150 if h<500 else 260) and not errs
            fails+=not ok
            print(f"{'ok  ' if ok else 'FAIL'} {name:16} {w}x{h} {mode:7} board {m['board']:.0f}px  page {m['sw']}x{m['sh']}  buttons end {m['btnBottom']:.0f}  smallest button {m['minBtn']:.0f}px"+(f"  errors {errs}" if errs else ''))
            if a.shots:
                os.makedirs(a.shots,exist_ok=True);pg.screenshot(path=f"{a.shots}/{w}x{h}-{mode}-safe{top}-{bottom}.png")
            pg.close()
    b.close()
tmp.unlink()
sys.exit(1 if fails else 0)
