# Real-browser smoke test in headless Chrome: touch swipes, keyboard play, reduced motion, no console errors.
# usage: python3 browser.py [--shots DIR]
import sys,os,pathlib,argparse
from playwright.sync_api import sync_playwright
ap=argparse.ArgumentParser();ap.add_argument('--shots');a=ap.parse_args()
url=(pathlib.Path(__file__).resolve().parent.parent/'index.html').as_uri()
# A no-match board where swapping cells 2 and 10 makes three in a row on the top row
SETUP="""()=>{const P=[[0,1,2,3,0,1,2,3],[2,3,0,1,2,3,0,1],[1,2,3,0,1,2,3,0],[3,0,1,2,3,0,1,2],[0,1,2,3,0,1,2,3],[2,3,0,1,2,3,0,1],[1,2,3,0,1,2,3,0],[3,0,1,2,3,0,1,2]];
  P[0][0]=1;P[0][1]=1;P[1][2]=1;board=P.map(r=>r.map(c=>({id:nextId++,color:c,special:0})));resync();score=0;updateHUD()}"""
fails=0
def check(name,ok,extra=''):
    global fails;fails+=not ok;print(('ok   ' if ok else 'FAIL ')+name+(f'  ({extra})' if extra else ''))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    # --- touch swipe on a phone
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True)
    pg=ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and errs.append(m.text))
    pg.goto(url);pg.wait_for_timeout(300);pg.evaluate("enterMode('zen');closeModals()");pg.wait_for_timeout(700);pg.evaluate(SETUP)
    box=pg.locator('#board').bounding_box();cs=box['width']/8
    x,y=box['x']+2.5*cs,box['y']+1.5*cs  # centre of cell 10
    cdp=ctx.new_cdp_session(pg)
    def touch(t,pts):cdp.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':px,'y':py} for px,py in pts]})
    touch('touchStart',[(x,y)])
    for i in range(1,6):touch('touchMove',[(x,y-cs*.2*i)])
    touch('touchEnd',[]);pg.wait_for_timeout(1200)
    check('touch: swipe up on a phone swaps and scores',pg.evaluate('score')>0,f"score {pg.evaluate('score')}")
    # two fingers: the second finger must not start its own swipe
    pg.evaluate(SETUP);x2,y2=box['x']+6.5*cs,box['y']+6.5*cs
    touch('touchStart',[(x,y)]);touch('touchStart',[(x,y),(x2,y2)])
    for i in range(1,6):touch('touchMove',[(x,y-cs*.2*i),(x2+cs*.2*i,y2)])
    touch('touchEnd',[]);pg.wait_for_timeout(1200)
    check('touch: two-finger swipe still makes the first finger\'s move',pg.evaluate('score')>0)
    check('touch: no page errors',not errs,'; '.join(errs[:2]))
    ctx.close()
    # --- keyboard on a laptop, reduced motion on
    ctx=b.new_context(viewport={'width':1280,'height':800},reduced_motion='reduce')
    pg=ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(url);pg.wait_for_timeout(300);pg.evaluate("enterMode('zen');closeModals()");pg.wait_for_timeout(700);pg.evaluate(SETUP)
    pg.keyboard.press('Tab')
    check('keyboard: Tab reaches the board first',pg.evaluate("document.activeElement.id")=='board',pg.evaluate("document.activeElement.id"))
    check('keyboard: cursor ring is visible when focused from the keyboard',pg.evaluate("getComputedStyle($('#cursor')).display")=='block')
    for k in ['ArrowRight','ArrowRight','ArrowDown']:pg.keyboard.press(k)
    check('keyboard: cursor cell is described for screen readers','Row 2, column 3' in pg.evaluate("$('#srCursor').textContent"),pg.evaluate("$('#srCursor').textContent"))
    if a.shots:os.makedirs(a.shots,exist_ok=True);pg.screenshot(path=f'{a.shots}/keyboard-cursor.png')
    pg.keyboard.press('Enter');pg.keyboard.press('ArrowUp');pg.keyboard.press('Enter');pg.wait_for_timeout(1200)
    check('keyboard: Enter, Up, Enter swaps and scores',pg.evaluate('score')>0)
    check('keyboard: score is announced',pg.evaluate("/Score/.test($('#sr').textContent)"),pg.evaluate("$('#sr').textContent"))
    check('reduced motion: special/hint loops are off',pg.evaluate("(()=>{const d=document.createElement('div');d.className='gem hint';d.innerHTML='<div class=g></div>';$('#board').appendChild(d);const n=getComputedStyle(d.firstChild).animationName;d.remove();return n})()")=='none')
    pg.keyboard.press('Tab');pg.keyboard.press('Tab');pg.keyboard.press('Tab');pg.keyboard.press('Tab');pg.keyboard.press('Enter')
    check('keyboard: menu opens from the ☰ button and focus moves into it',pg.evaluate("!!$('#menu.open')&&$('#menu').contains(document.activeElement)"),pg.evaluate("document.activeElement.textContent"))
    for _ in range(30):pg.keyboard.press('Tab')
    check('keyboard: Tab stays inside the open menu',pg.evaluate("$('#menu').contains(document.activeElement)"))
    pg.keyboard.press('Escape')
    check('keyboard: Escape closes the menu',not pg.evaluate("!!$('#menu.open')"))
    check('keyboard: no page errors',not errs,'; '.join(errs[:2]))
    ctx.close();b.close()
print('all passed' if not fails else f'{fails} failing');sys.exit(1 if fails else 0)
