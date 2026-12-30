// Plays many random moves in every mode and checks board/DOM invariants after each one.
// usage: node fuzz.js [movesPerMode] [seed]
const {boot,sleep,until}=require('./harness');
const MOVES=+process.argv[2]||60, SEED=+process.argv[3]||1;

function invariants(t,label){
  const {g}=t,problems=[];
  const N=8,mode=g('mode'),board=g('board'),holes=g('holes'),els=g('els');
  const ids=new Set();
  for(let r=0;r<N;r++)for(let c=0;c<N;c++){
    const x=board[r][c],k=r*N+c;
    if(holes.has(k)){if(x) problems.push(`gem in hole ${k}`);continue}
    if(!x){if(mode!=='saga') problems.push(`empty cell ${k}`);continue}
    if(ids.has(x.id)) problems.push(`duplicate id ${x.id}`);ids.add(x.id);
    if(!els.has(x.id)) problems.push(`no element for gem at ${k}`);
    if(x.done) problems.push(`stale done flag at ${k}`);
    if(x.color<0&&x.special!==2&&!x.dirt&&!x.block&&!x.ing) problems.push(`colourless gem at ${k}`);
  }
  if(els.size!==ids.size) problems.push(`els ${els.size} != gems ${ids.size}`);
  const domGems=t.w.document.querySelectorAll('#board > .gem').length;
  if(domGems!==ids.size) problems.push(`DOM gems ${domGems} != ${ids.size}`);
  if(g('findMatches()').any) problems.push('matches left on settled board');
  if(!g('runOver')&&!g('findMove()')) problems.push('no move available');
  if(g('pending')) problems.push('pending move left over');
  if(problems.length) throw new Error(label+': '+problems.join('; '));
}
async function dismissModals(t){
  const {$,g}=t;
  for(let i=0;i<20;i++){
    if($('#spinner.open')&&!$('#stopBtn').disabled) $('#stopBtn').click();
    else if($('#start.open')) $('#playBtn').click();
    else if($('#win.open')) $('#nextBtn').click();
    else if($('#fail.open')) $('#retryBtn').click();
    else if($('#over.open')) $('#againBtn').click();
    else if(!$('.modal.open')) return;
    await sleep(20);
  }
}
async function settle(t){await until(()=>{if(t.$('.modal.open')) dismissModals(t);return !t.g('busy')&&!t.$('.modal.open')},20000);await sleep(30)}

(async()=>{
  const modes=['classic','zen','blitz','mine','ice','fly','saga'];
  let fails=0;
  for(const m of modes){
    const t=boot({seed:SEED});
    await sleep(50);
    t.g(`enterMode('${m}')`);
    if(m==='saga') t.g('sagaMeta.cur=7;startLevel(7)');
    await dismissModals(t);await settle(t);
    let played=0;
    try{
      for(let i=0;i<MOVES;i++){
        if(t.g('runOver')){await dismissModals(t);await settle(t);continue}
        const mv=t.g('findMove()');
        if(!mv) throw new Error('no move before move '+i);
        t.g(`trySwap(${mv[0]},${mv[1]})`);
        // sometimes queue a mid-air move while the cascade runs
        if(i%5===2){await sleep(3);const mv2=t.g('findMove()');if(mv2) t.g(`trySwap(${mv2[0]},${mv2[1]})`)}
        await settle(t);
        if(m==='blitz') t.g('timeLeft=60');
        if(m==='ice') t.g('iceH=iceH.map(()=>0)');
        if(!t.g('runOver')) invariants(t,`${m} move ${i}`);
        played++;
      }
      if(t.errors.length) throw new Error('runtime errors: '+t.errors.slice(0,3).join(' | '));
      console.log(`ok   ${m.padEnd(8)} ${played} moves, score ${t.g('score')}`);
    }catch(e){fails++;console.log(`FAIL ${m.padEnd(8)} ${e.message}`);if(t.errors.length) console.log('     errors:',t.errors.slice(0,3).join(' | '))}
    t.w.close();
  }
  process.exit(fails?1:0);
})();
