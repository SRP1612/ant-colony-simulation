/* The page's line to the simulation. Two modes, one interface:
   - local: the sim runs on this page (tests, window.antsim, browsers without module workers, ?worker=0). `sim`
     (state.js) is the real thing; commands run on the spot and the map layers' changes are worked out here.
   - worker: the sim runs in a module worker (src/sim/worker.js, src/sim/host.js). `sim` on this page is a mirror that
     the worker's messages fill: render frames (wire.js) for the moving things, terrain and overlay diffs for the map,
     4 Hz state for the colony numbers, events for the hooks (toasts, sounds, goals, alerts).
   Protocol (page -> worker): boot {s, aspect}, cmd {name, args, id?}, set {s}, pause {v}, view {v, overlay},
     aspect {v}, want {buf}, insp {kind, id}, q {id, what, args}.
   (worker -> page): hello, ev {e: [[name, ...args], ...]}, world, frame {buf, h}, terrain {n, b}, ov {v, idx+val | full},
     state, reply {id, r | err}. See host.js for what each carries. */
import {onSaveS,S} from './config.js';
import {chT} from './sim/colony.js';
import {CMD} from './sim/commands.js';
import {GOALS} from './sim/goals.js';
import {hooks} from './sim/hooks.js';
import {inspectInfo,kindOf} from './sim/inspect.js';
import {checkSave,restore,snapshot} from './sim/save.js';
import {packSave} from './sim/savefile.js';
import {sim} from './sim/state.js';
import {summary as sumLocal} from './sim/summary.js';
import {overlayS,overlayU,Tracker} from './sim/track.js';
import {resetMirror,setInspected,unpackFrame} from './sim/wire.js';
import {page} from './view.js';
import {ugUnpack} from './world/underground.js';
/* ---------------- local mode ---------------- */
/* the overlay grids, double-buffered so each pull can be compared with the last: a list of changed cells, or everything */
function ovPair(Ctor,fill){
  let a=null,b=null;
  return{reset(){a=b=null},pull(){
    const N=sim.N;if(!a||a.length!==N){a=new Ctor(N);b=null}
    fill(a);const cur=a;let list=null;
    if(b&&b.length===N){let n=0;const tmp=ovList(N);for(let i=0;i<N&&n<=N>>2;i++)if(cur[i]!==b[i])tmp[n++]=i;if(n<=N>>2)list=tmp.subarray(0,n)}
    a=b||new Ctor(N);b=cur;return{d:cur,list};
  }};
}
let ovBuf=null;const ovList=N=>ovBuf&&ovBuf.length>=N?ovBuf:(ovBuf=new Int32Array(N));
export const localSource=(()=>{
  const tr=new Tracker(),oS=ovPair(Uint32Array,overlayS),oU=ovPair(Uint8Array,overlayU);
  return{
    reset(){tr.reset();oS.reset();oU.reset()},
    terrain:()=>tr.terrain(),
    ug(){if(sim.ugChFull){sim.ugChFull=false;sim.ugCh=[];return null}const c=sim.ugCh||[];sim.ugCh=[];return c},   // v1.5
    overlay:v=>(v==='S'?oS:oU).pull(),
    temps:()=>sim.CH.map((h,j)=>h.cells.length?chT(j):27)
  };
})();
/* ---------------- worker mode ---------------- */
let ugIn=[];let wk=null,qid=0,last=null,frameIn=null,wantOut=false,sent={};
const pending=new Map();
export const mode={worker:false,error:null};
const post=(m,tr)=>wk.postMessage(m,tr||[]);
/* what the map layers pull from in worker mode: the diffs the worker sent since the last pull */
const wSrc=(()=>{
  let full=true,mark=null,list=null,n=0;const ov={S:{d:null,mark:null,list:null,n:0,full:true,fresh:false},U:{d:null,mark:null,list:null,n:0,full:true,fresh:false}};
  return{
    world(){full=true;mark=new Uint8Array(sim.N);list=new Int32Array(1024);n=0;for(const v of ['S','U']){const o=ov[v];o.d=null;o.mark=new Uint8Array(sim.N);o.n=0;o.full=true;o.fresh=false}},
    dirty(i){if(full||mark[i])return;mark[i]=1;if(n===list.length){const l2=new Int32Array(n*2);l2.set(list);list=l2}list[n++]=i},
    ov(m){
      const o=ov[m.v];if(!o.mark)return;
      if(m.full){o.d=m.full;o.full=true;o.fresh=true;return}
      if(!o.d)return;const d=o.d,idx=m.idx,val=m.val;
      for(let k=0;k<idx.length;k++){const i=idx[k];d[i]=val[k];if(!o.full&&!o.mark[i]){o.mark[i]=1;if(!o.list||o.n===o.list.length){const l2=new Int32Array(Math.max(256,o.n*2));if(o.list)l2.set(o.list.subarray(0,o.n));o.list=l2}o.list[o.n++]=i}}
      o.fresh=true;
    },
    reset(){full=true;for(const v of ['S','U']){const o=ov[v];if(o.d){o.full=true;o.fresh=true}}},
    terrain(){if(full){if(!mark)return null;full=false;n=0;return null}const out=list.slice(0,n);for(let k=0;k<n;k++)mark[list[k]]=0;n=0;return out},
    overlay(v){
      const o=ov[v];if(!o.fresh||!o.d)return null;o.fresh=false;
      if(o.full){o.full=false;o.n=0;return{d:o.d,list:null}}
      const l=o.list.subarray(0,o.n);for(let k=0;k<o.n;k++)o.mark[l[k]]=0;const r={d:o.d,list:l.slice()};o.n=0;return r;
    },
    ug(){const c=ugIn;ugIn=[];return c},   // v1.5: buried things that changed
    temps:()=>last&&last.temps||[]
  };
})();
export let source=localSource;
export const temps=()=>source.temps();
export const digProg=()=>mode.worker?(sim.dprogV||0):sim.dprog&&sim.digT>=0?sim.dprog[sim.digT]:0;
function onMsg(e){
  const m=e.data;
  switch(m.t){
    case 'ev':for(const x of m.e)runEv(x);break;
    case 'world':applyWorld(m);break;
    case 'frame':frameIn=m;wantOut=false;break;
    case 'terrain':{if(!sim.soil)break;const I=new Int32Array(m.b),F=new Float32Array(m.b),s=sim;
      for(let k=0;k<m.n;k++){const o=k*5,i=I[o],p=I[o+1];s.soil[i]=p&255;s.rock[i]=(p>>8)&255;s.roots[i]=(p>>16)&255;s.fQ[i]=(p>>>24)&255;s.cham[i]=I[o+2];s.fAmt[i]=F[o+3];s.mound[i]=F[o+4];wSrc.dirty(i)}
      break}
    case 'ov':wSrc.ov(m);break;
    case 'props':sim.props=m.props;sim.shade=m.shade;break;   // v1.4 worldgen
    case 'ug':if(sim.ug)for(const [id,st] of m.ch){const it=sim.ug[id];if(it){it.st=st;ugIn.push(id)}}break;   // v1.5 underground
    case 'state':applyState(m);break;
    case 'reply':{const p=pending.get(m.id);if(p){pending.delete(m.id);if(m.err)p.rej(new Error(m.err));else p.res(m.r)}break}
  }
}
function runEv([name,...a]){
  if(name==='audio'){hooks.audio.play(a[0],a[1]||undefined);return}
  if(name==='goalReached'){hooks.goalReached(a[0].map(id=>GOALS.find(g=>g.id===id)).filter(Boolean));return}
  if(name==='settings'){Object.assign(S,a[0]);mute=true;try{saveS2()}finally{mute=false}return}
  const f=hooks[name];if(typeof f==='function')f(...a);
}
let mute=false,saveS2=()=>{};
function applyWorld(m){
  const s=sim;s.W=m.W;s.H=m.H;s.N=m.W*m.H;s.SC=m.SC;s.ex=m.ex;s.ey=m.ey;s.entI=m.entI;s.NB4=[1,-1,s.W,-s.W];
  for(const k in m.g)s[k]=m.g[k];
  s.props=m.props||[];s.shade=m.shade||null;   // v1.4 worldgen
  s.ug=ugUnpack(m.ug);ugIn=[];   // v1.5 underground
  s.col=m.col;s.rival=m.rival;s.CH=m.CH;s.events=m.events;s.hist=m.hist;s.evDirty=true;s.dprogV=0;
  resetMirror();for(const k of ['ants','rivals','brood','aphids','corpses','sdec','uFood','beetles','spiders','pits','webs','worms','spots','repletes','sprouts'])s[k]=[];
  s.beacon=null;   // v1.7: repletes, sprouts and the Keeper beacon come with the frames
  frameIn=null;wSrc.world();
  hooks.alloc();hooks.paintSurface();hooks.paintUnder();
  if(m.kind==='restored')hooks.restored({cams:m.cams});else hooks.newColony();
}
function applyState(m){
  last=m;const s=sim;if(!s.col)return;
  Object.assign(s.col,m.col);Object.assign(s.rival,m.rival);
  if(m.CH)s.CH=m.CH;if(m.hist)s.hist=m.hist;if(m.events){s.events=m.events;s.evDirty=true}
  page.simRate=m.simRate;
}
/* called once per animation frame in worker mode: takes the newest render frame and asks for the next one */
export function pump(){
  if(!mode.worker)return false;
  syncPage();
  if(frameIn){const f=frameIn;frameIn=null;if(sim.W)unpackFrame(f.buf,f.h);post({t:'want',buf:f.buf},[f.buf]);wantOut=true}
  else if(!wantOut){post({t:'want',buf:null});wantOut=true}
  return true;
}
/* pause (and a hidden page), the view, the overlay switch: sent when they change */
function syncPage(){
  const p=!!page.paused||document.hidden,v=page.split?'B':page.view,ov=!!S.overlay;   // v1.7: 'B' = both panes (split view)
  if(sent.p!==p){sent.p=p;post({t:'pause',v:p})}
  if(sent.v!==v||sent.ov!==ov){sent.v=v;sent.ov=ov;post({t:'view',v,overlay:ov})}
}
/* starts the worker; resolves true when it says hello, false (local mode) if it can't start */
export function startWorker(url,save){
  saveS2=save||(()=>{});
  return new Promise(res=>{
    let ok=false;
    try{wk=typeof url==='function'?url():new Worker(url,{type:'module'})}catch(e){mode.error=String(e&&e.message||e);res(false);return}
    const fail=e=>{if(ok)return;mode.error=String(e&&e.message||e||'worker failed');try{wk.terminate()}catch(_){}wk=null;res(false)};
    wk.onerror=e=>{if(!ok){e.preventDefault&&e.preventDefault();fail(e)}else console.error(e)};
    wk.onmessage=e=>{
      if(!ok){if(e.data&&e.data.t==='hello'){ok=true;mode.worker=true;source=wSrc;wk.onmessage=onMsg;
        post({t:'boot',s:{...S},aspect:hooks.aspect()});
        onSaveS(s=>{if(!mute&&wk)post({t:'set',s:{...s}})});
        document.addEventListener('visibilitychange',syncPage);
        res(true)}return}
    };
    setTimeout(()=>fail('the worker did not start'),8000);
  });
}
/* ---------------- one interface for the page ---------------- */
/* a command: runs here in local mode, in the worker otherwise (fire and forget; the effects come back as usual) */
export function cmd(name,...args){
  if(!mode.worker){const f=CMD[name];return typeof f==='function'?f(...args):undefined}   // a command this sim doesn't have yet does nothing
  if(name==='init')post({t:'aspect',v:hooks.aspect()});
  post({t:'cmd',name,args});
}
export const log=m=>cmd('log',m);
/* a question for the sim; always a promise */
export function query(what,args){
  if(!mode.worker)return Promise.resolve(localQuery(what,args));
  const id=++qid;return new Promise((res,rej)=>{pending.set(id,{res,rej});post({t:'q',id,what,args})});
}
function localQuery(what,args){
  if(what==='snapshot')return snapshot();
  if(what==='summary')return sumLocal();
  throw new Error('no such query: '+what);
}
export const getSnapshot=()=>query('snapshot',{cams:hooks.cams()});
/* what a save slot stores (savefile.js): packed and compressed in the worker, or here in local mode */
export const getSaveRecord=()=>mode.worker?query('saveRec',{cams:hooks.cams()}):packSave(snapshot());
/* applies a save: vetted here first so a bad file fails right away, in either mode */
export function restoreSave(d){
  if(!mode.worker){restore(d);return}
  checkSave(d);post({t:'cmd',name:'restore',args:[d]});
}
/* the Stats panel's and the alerts' counts */
export const summary=()=>mode.worker?(last&&last.sum||null):sumLocal();
/* the inspector: which entity, and its rows (worker mode: the latest the worker sent, null until it has) */
const PAGE_INSP=new Set(['prop','ug','chamber','rival_nest','replete']);
export function inspectTarget(o){if(o&&PAGE_INSP.has(o.kind))o=null;if(mode.worker){setInspected(o);post({t:'insp',kind:o?kindOf(o):null,id:o?o.id:null})}}   // props, buried things, chambers, the rival nest and repletes are inspected on the page
/* (worker mode: the page's ants and rivals are pooled objects that the next frame may fill with another ant; setInspected
   pins the one the inspector now holds, so it stays that ant, wire.js) */
export function inspectRows(o){
  if(!mode.worker)return inspectInfo(o);
  const r=last&&last.insp;return r&&r.key===kindOf(o)+':'+o.id?r:null;
}
