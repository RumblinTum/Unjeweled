// Targeted regression tests. usage: node regress.js
const {boot,sleep,until}=require('./harness');
const tests=[];
const test=(name,fn)=>tests.push([name,fn]);
const assert=(c,msg)=>{if(!c) throw new Error(msg)};

// A board with no matches and no special gems: colours follow a pattern that never lines up 3 or makes a 2x2
const PLAIN=[[0,1,2,3,0,1,2,3],[2,3,0,1,2,3,0,1],[1,2,3,0,1,2,3,0],[3,0,1,2,3,0,1,2],
             [0,1,2,3,0,1,2,3],[2,3,0,1,2,3,0,1],[1,2,3,0,1,2,3,0],[3,0,1,2,3,0,1,2]];
function setBoard(t,grid,patch={}){
  t.w.__grid=grid;t.w.__patch=patch;
  t.g(`board=__grid.map((row,r)=>row.map((c,j)=>c===null?null:Object.assign({id:nextId++,color:c,special:0},__patch[r*N+j]||{})));resync();`);
}
const settle=t=>until(()=>!t.g('busy'),10000).then(()=>sleep(30));
const ptr=(t,type,x,y,extra={})=>{
  const e=new t.w.MouseEvent(type,{clientX:x,clientY:y,bubbles:true});
  Object.defineProperty(e,'isPrimary',{value:extra.isPrimary!==false});
  Object.defineProperty(e,'pointerId',{value:extra.id||1});
  t.$('#board').dispatchEvent(e);
};
const cellXY=k=>[(k%8)*50+25,(k/8|0)*50+25]; // harness board is 400x400
const key=(t,k,opts={})=>t.$('#board').dispatchEvent(new t.w.KeyboardEvent('keydown',{key:k,bubbles:true,...opts}));

test('swipe during the Mix shuffle is dropped, not replayed on the next move',async()=>{
  const t=boot({seed:3});await sleep(30);t.g("enterMode('zen')");await settle(t);
  t.$('#shuffleBtn').click();
  const mv=t.g('findMove()');t.g(`trySwap(${mv[0]},${mv[1]})`);
  await settle(t);
  assert(t.g('pending')===null,'a move made while shuffling was left pending and would fire on the next move');
});

test('swipe during a classic level-up board reset is dropped',async()=>{
  const t=boot({seed:4});await sleep(30);t.g("enterMode('classic')");await settle(t);
  t.g('busy=true');const mv=t.g('findMove()');t.g(`trySwap(${mv[0]},${mv[1]})`);
  assert(t.g('pending')===null,'non-cascade busy state queued a move');
  t.g('busy=false');
});

test('mid-air move during a cascade is still taken',async()=>{
  const t=boot({seed:5});await sleep(30);t.g("enterMode('zen')");await settle(t);
  const mv=t.g('findMove()');t.g(`trySwap(${mv[0]},${mv[1]})`);
  await sleep(1);
  assert(t.g('busy'),'expected the first move to be running');
  const mv2=t.g('findMove()');t.g(`trySwap(${mv2[0]},${mv2[1]})`);
  assert(t.g('pending')!==null,'mid-air move was not queued during the cascade');
  await settle(t);
  assert(t.g('pending')===null,'mid-air move never ran');
});

test('Candy Saga: finishing the goals wins even if a candy bomb hits zero on that move',async()=>{
  const t=boot({seed:6});await sleep(30);t.g("sagaMeta.cur=1;enterMode('saga')");await settle(t);
  t.$('#playBtn').click();
  const g=PLAIN.map(r=>r.slice());g[0][0]=1;g[0][1]=1;g[1][2]=1; // swap 2<->10 makes 1,1,1 on the top row
  setBoard(t,g,{63:{bomb:1}});
  t.g("extra.goals=[{t:'jelly'}];extra.jelly=Array(64).fill(0);extra.jelly[0]=1;extra.init={jelly:1};extra.moves=10");
  t.g('trySwap(2,10)');
  await until(()=>t.$('#spinner.open')||t.$('#win.open')||t.$('#fail.open'),5000);
  if(t.$('#spinner.open')){t.g("$('#stopBtn').onclick=null");} // a missed defuse would end the level
  await sleep(300);
  assert(!t.$('#spinner.open'),'bomb defuse spinner opened after the level goals were already met');
  assert(t.$('#win.open'),'level was not won');
});

test('second finger does not hijack a swipe',async()=>{
  const t=boot({seed:7});await sleep(30);t.g("enterMode('zen')");await settle(t);
  setBoard(t,PLAIN);
  ptr(t,'pointerdown',...cellXY(9));
  ptr(t,'pointerdown',...cellXY(40),{isPrimary:false,id:2});
  let d=t.g('drag');
  assert(d&&d.k===9,'second pointer replaced the first drag');
  ptr(t,'pointermove',cellXY(40)[0]+40,cellXY(40)[1],{isPrimary:false,id:2});
  d=t.g('drag');
  assert(d&&!d.moved&&!t.g('busy'),'second finger moving swiped the first finger\'s gem');
});

test('selection highlight stays on the selected cell after gems fall',async()=>{
  const t=boot({seed:8});await sleep(30);t.g("enterMode('zen')");await settle(t);
  setBoard(t,PLAIN);
  t.g('boostCascade([8])');await sleep(1);
  t.g('select(0)');
  await settle(t);
  const sel=[...t.w.document.querySelectorAll('#board .gem.sel')];
  const want=t.g('els.get(at(0).id)');
  assert(sel.length===1&&sel[0]===want,`highlight on ${sel.length} gems, not on the gem now in the selected cell`);
});

test('a wrapped candy that is the swap spot of a 4-match still goes off twice',async()=>{
  const t=boot({seed:9});await sleep(30);t.g("sagaMeta.cur=1;enterMode('saga')");await settle(t);
  t.$('#playBtn').click();
  const g=PLAIN.map(r=>r.slice());
  // row 3: 2,2,_,2 with a wrapped 2 dropped into slot 3*8+2 from row 2
  g[3]=[2,2,0,2,1,3,1,0];g[2][2]=2;
  setBoard(t,g,{18:{special:9}});
  t.g("extra.goals=[{t:'score',n:1e9}];extra.moves=10");
  t.g('window.__second=0;const wb=wrappedBurst;wrappedBurst=(k,c,second)=>{if(second) __second++;return wb(k,c,second)}');
  t.g('trySwap(18,26)');
  await sleep(1);await settle(t);
  assert(t.g('__second')>0,'wrapped candy was overwritten by the new striped candy before its second blast');
});

test('blitz clock pauses while the tab is hidden',async()=>{
  const t=boot({seed:10,speed:1});await sleep(30);t.g("enterMode('blitz')");await settle(t);
  Object.defineProperty(t.w.document,'hidden',{configurable:true,get:()=>true});
  const before=t.g('timeLeft');await sleep(450);
  assert(Math.abs(t.g('timeLeft')-before)<.05,`clock ran while hidden (${before} -> ${t.g('timeLeft')})`);
});

test('keyboard: arrows move the cursor, Enter selects, Enter on a neighbour swaps',async()=>{
  const t=boot({seed:11});await sleep(30);t.g("enterMode('zen')");await settle(t);
  const g=PLAIN.map(r=>r.slice());g[0][0]=1;g[0][1]=1;g[1][2]=1;setBoard(t,g);
  t.$('#board').focus();
  assert(t.$('#board').tabIndex===0,'board is not focusable');
  key(t,'ArrowRight');key(t,'ArrowRight');key(t,'Enter');
  assert(t.g('selected')===2,'Enter did not select the cursor cell');
  key(t,'ArrowDown');key(t,' ');
  await sleep(1);assert(t.g('busy'),'Space on a neighbour did not swap');
  await settle(t);
  assert(t.g('score')>0,'keyboard swap did not score');
});

test('keyboard: Shift+arrow swaps straight away, Escape clears selection and closes the menu',async()=>{
  const t=boot({seed:12});await sleep(30);t.g("enterMode('zen')");await settle(t);
  const g=PLAIN.map(r=>r.slice());g[0][0]=1;g[0][1]=1;g[1][2]=1;setBoard(t,g);
  key(t,'ArrowRight');key(t,'ArrowRight');key(t,'ArrowDown');key(t,'ArrowUp',{shiftKey:true});
  await sleep(1);assert(t.g('busy'),'Shift+Arrow did not swap');await settle(t);
  key(t,'Enter');assert(t.g('selected')!==null,'no selection');
  key(t,'Escape');assert(t.g('selected')===null,'Escape did not clear the selection');
  t.$('#menuBtn').click();assert(t.$('#menu.open'),'menu did not open');
  t.w.document.dispatchEvent(new t.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert(!t.$('#menu.open'),'Escape did not close the menu');
});

test('accessibility: icon buttons are labelled, modals are dialogs, toasts reach a live region',async()=>{
  const t=boot({seed:13});await sleep(30);t.g("enterMode('zen')");await settle(t);
  for(const b of t.w.document.querySelectorAll('.btns button')){
    const name=b.getAttribute('aria-label')||b.textContent;
    assert(/[a-z]{3}/i.test(name),`button ${b.id} has no readable name (${name})`);
  }
  for(const m of t.w.document.querySelectorAll('.modal')) assert(m.getAttribute('role')==='dialog'&&m.getAttribute('aria-modal')==='true',`#${m.id} is not a dialog`);
  t.g("toast('Level 2!')");
  const live=t.$('[aria-live]');
  assert(live&&/Level 2!/.test(live.textContent),'toast text did not reach a live region');
  const board=t.$('#board');
  assert(board.getAttribute('aria-label'),'board has no label');
});

test('save and reload keeps the board',async()=>{
  const t=boot({seed:14});await sleep(30);t.g("enterMode('classic')");await settle(t);
  const mv=t.g('findMove()');t.g(`trySwap(${mv[0]},${mv[1]})`);await settle(t);
  t.g('save()');
  const raw=t.w.localStorage.getItem('unjeweled.v1'),colors=t.g('JSON.stringify(board.map(r=>r.map(g=>g.color)))'),score=t.g('score');
  const t2=boot({storage:{'unjeweled.v1':raw}});await sleep(30);await settle(t2);
  assert(t2.g('mode')==='classic'&&t2.g('score')===score,'score not restored');
  assert(t2.g('JSON.stringify(board.map(r=>r.map(g=>g.color)))')===colors,'board not restored');
});

test('no runtime errors on boot in any mode',async()=>{
  const t=boot({seed:15});await sleep(30);
  for(const m of ['classic','zen','blitz','mine','ice','fly','saga']){t.g(`enterMode('${m}')`);await settle(t)}
  assert(!t.errors.length,t.errors.join(' | '));
});

(async()=>{
  const only=process.argv[2];let fails=0;
  for(const [name,fn] of tests){
    if(only&&!name.includes(only)) continue;
    try{await fn();console.log('ok   '+name)}catch(e){fails++;console.log('FAIL '+name+'\n     '+e.message)}
  }
  console.log(fails?`${fails} failing`:'all passed');
  process.exit(fails?1:0);
})();
