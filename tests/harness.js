// Loads index.html into jsdom with the browser APIs it needs stubbed out, and speeds up its timers.
// Game globals (top-level let/const) are reachable through g.eval('name').
const fs=require('fs'),path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const HTML=fs.readFileSync(process.env.UNJ_HTML||path.join(__dirname,'..','index.html'),'utf8');

function boot({storage={},speed=40,seed}={}){
  const errors=[];
  const vc=new VirtualConsole();
  vc.on('jsdomError',e=>errors.push(e.message||String(e)));
  vc.on('error',(...a)=>errors.push(a.join(' ')));
  const dom=new JSDOM(HTML,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.test/',virtualConsole:vc,
    beforeParse(w){
      for(const [k,v] of Object.entries(storage)) w.localStorage.setItem(k,v);
      if(seed!==undefined){let a=seed;w.Math.random=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
      const st=w.setTimeout.bind(w);
      w.setTimeout=(f,ms,...a)=>st(f,Math.max(0,(ms||0)/speed),...a);
      w.ResizeObserver=class{observe(){}disconnect(){}};
      w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({},{get:()=>()=>{}});
      w.matchMedia=w.matchMedia||(()=>({matches:false,addEventListener(){},removeEventListener(){}}));
      w.alert=()=>{};w.confirm=()=>true;w.prompt=()=>null;
      const param={setValueAtTime(){},exponentialRampToValueAtTime(){},value:0};
      const anode=()=>({connect:x=>x,start(){},stop(){},frequency:param,gain:param,type:'',buffer:null});
      w.AudioContext=function(){return {currentTime:0,sampleRate:8000,state:'running',resume(){},destination:{},
        createOscillator:anode,createGain:anode,createBiquadFilter:anode,createBufferSource:anode,
        createBuffer:(c,n)=>({getChannelData:()=>new Float32Array(n)})}};
      w.HTMLElement.prototype.setPointerCapture=function(){};
      w.HTMLElement.prototype.getBoundingClientRect=function(){return {left:0,top:0,width:400,height:400,right:400,bottom:400}};
      w.addEventListener('error',e=>errors.push(e.message));
      w.addEventListener('unhandledrejection',e=>errors.push('unhandled rejection: '+(e.reason&&e.reason.stack||e.reason)));
    }});
  const w=dom.window;
  return {dom,w,errors,g:s=>w.eval(s),$:s=>w.document.querySelector(s)};
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=8000){const t=Date.now();while(Date.now()-t<ms){if(fn()) return true;await sleep(5)}return false}
module.exports={boot,sleep,until};
