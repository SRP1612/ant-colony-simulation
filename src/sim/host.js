/* The simulation's side of the worker (src/sim/worker.js is the entry): runs the fixed-step tick loop on its own thread
   and talks to the page only through messages. See src/bridge.js for the page's side and the protocol.
   Out (worker -> page), in this order within a slice:
     ev       hook events in the order they happened: toast, buzz, audio (name + {x,y,L} for positional sound), look,
              goalsReset/goalsSync/goalsChanged/goalReached, alerts, settings (S changed by a load)
     world    on a new colony or a load: sizes, the static noise grids, every terrain grid, col, rival, chambers
     frame    when the page has asked (want) and something changed: the render snapshot (wire.js), transferred
     terrain  at most 10 Hz: changed cells with their terrain values, transferred
     ov       at most 10 Hz: the overlay grid of the view the page shows (pheromones on the surface, water below),
              as a list of changed cells or in full
     state    4 times a second: col, rival, chambers (when they change), history, events, summary counts, chamber
              temperatures, sim rate, the inspector's rows
     reply    the answer to a query {t:'q'} or a command sent with an id
   In (page -> worker): boot, cmd {name,args,id?}, set {s} (settings), pause {v}, view {v,overlay}, want {buf},
   insp {kind,id}, q {id,what,args}. */
import {onSaveS,S} from '../config.js';
import {chT,tick} from './colony.js';
import {CMD} from './commands.js';
import {hooks} from './hooks.js';
import {findEntity,inspectInfo} from './inspect.js';
import {snapshot} from './save.js';
import {logEvent,sim} from './state.js';
import {summary} from './summary.js';
import {overlayS,overlayU,TER,Tracker} from './track.js';
import {packFrame} from './wire.js';
import {packSave} from './savefile.js';
import {growColony} from './debug.js';
import {DT} from '../util/math.js';
import {ugPack} from '../world/underground.js';
const now=()=>performance.now();
export function startHost(port){
  const post=(m,tr)=>port.postMessage(m,tr||[]);
  let events=[],aspect=1.8,cams=undefined,world=null,changed=true,want=false,spare=null,paused=false,view='S',overlay=true;
  let acc=0,last=now(),simRate=1,lastTerr=-1e9,lastState=-1e9,lastCH='',lastHist=-1,errs=0,insp=null,inspKey=null,lastFull=-1e9,viewT=-1e9;
  let nAud=0;const ev=(...e)=>{if(e[0]==='audio'){if(++nAud>32)return}events.push(e)};   // at 16x a slice can make hundreds of sounds: the page plays a few anyway
  Object.assign(hooks,{toast:m=>ev('toast',m),buzz:ms=>ev('buzz',ms),audio:{play:(n,o)=>ev('audio',n,o)},look:(sp,bi)=>ev('look',sp,bi),
    alloc(){},paintSurface(){},paintUnder(){},paintCell(){},aspect:()=>aspect,
    newColony(){world='new';insp=null},restored(d){world='restored'},cams:()=>cams,
    goalsReset:()=>ev('goalsReset'),goalsSync:()=>ev('goalsSync'),goalsChanged:()=>ev('goalsChanged'),goalReached:hit=>ev('goalReached',hit.map(x=>x.id)),alerts:()=>ev('alerts')});
  onSaveS(s=>ev('settings',{...s}));   // a load changed the settings: the page keeps (and stores) its own copy
  const tr=new Tracker(),ovPrev={S:null,U:null};
  const flushEv=()=>{nAud=0;if(events.length){post({t:'ev',e:events});events=[]}};
  function sendWorld(kind){
    const s=sim,g={};for(const k of [...TER,'tA','tB','tV','uV'])g[k]=s[k].slice();
    tr.reset();tr.terrain();for(const v of ['S','U'])if(ovPrev[v])ovPrev[v].ok=false;lastCH='';lastHist=-1;lastFull=-1e9;
    s.ugCh=[];s.ugChFull=false;s.ugDirty=false;
    post({t:'world',kind,W:s.W,H:s.H,SC:s.SC,ex:s.ex,ey:s.ey,entI:s.entI,g,props:s.props||[],ug:ugPack(s.ug),shade:s.shade?s.shade.slice():null,col:colOut(),rival:{...s.rival},CH:chOut(),events:s.events.slice(),hist:s.hist.slice(),cams:kind==='restored'?cams0:null},Object.values(g).map(a=>a.buffer));
    s.evDirty=false;s.propsDirty=false;lastProps=now();
  }
  let cams0=null,lastProps=-1e9;
  /* v1.4 worldgen: props (logs, stones, scenery) are a short list; it goes over whole when it changes and every 2 s */
  function sendProps(){sim.propsDirty=false;lastProps=now();post({t:'props',props:sim.props||[],shade:sim.shade?sim.shade.slice():null})}
  /* v1.5 underground: the buried things' states that changed (seen, reached, gone), as [id, state] pairs */
  function sendUg(){const s=sim;s.ugDirty=false;const full=s.ugChFull;s.ugChFull=false;const ch=(full?s.ug.map(it=>it.id):[...new Set(s.ugCh)]).map(id=>[id,s.ug[id].st]);s.ugCh=[];if(ch.length)post({t:'ug',ch})}
  const colOut=()=>{const c={...sim.col,blocked:undefined,rootTips:undefined};const q=sim.col.queen;c.queen=q?{energy:q.energy,cx:q.cx,cy:q.cy,id:q.id}:null;return c};
  const chOut=()=>sim.CH.map(h=>({name:h.name,cx:h.cx,cy:h.cy,rx:h.rx,ry:h.ry,cells:h.cells.slice(),role:h.role,pending:!!h.pending,stress:h.stress||0,locked:!!h.locked}));
  const chSig=()=>{let s=sim.CH.length+':';for(const h of sim.CH)s+=h.cells.length+h.role+(h.name||'')+((h.stress||0)*20|0)+(h.locked?'L':'')+',';return s};
  function sendTerrain(){
    const list=tr.terrain();if(!list){sendWorld('new');return}
    const n=list.length;if(!n)return;
    const b=new ArrayBuffer(n*20),I=new Int32Array(b),F=new Float32Array(b),s=sim;
    for(let k=0;k<n;k++){const i=list[k],o=k*5;I[o]=i;I[o+1]=s.soil[i]|s.rock[i]<<8|s.roots[i]<<16|s.fQ[i]<<24;I[o+2]=s.cham[i];F[o+3]=s.fAmt[i];F[o+4]=s.mound[i]}
    post({t:'terrain',n,b},[b]);
  }
  /* v1.7.1: two overlay grids per view that take turns (this pull and the last one, never transferred) and one index
     scratch: only what goes out (the changed cells, or a full copy) is allocated, not 2-3 grids 10 times a second */
  let ovIdx=null;
  function sendOverlay(v){
    const N=sim.N,C=v==='S'?Uint32Array:Uint8Array;let st=ovPrev[v];
    if(!st||st.a.length!==N)st=ovPrev[v]={a:new C(N),b:new C(N),ok:false};
    const cur=v==='S'?overlayS(st.a):overlayU(st.a),prev=st.b,had=st.ok;st.a=prev;st.b=cur;st.ok=true;
    if(had){
      if(!ovIdx||ovIdx.length!==N>>2)ovIdx=new Int32Array(N>>2);
      let n=0;const idx=ovIdx;for(let i=0;i<N;i++)if(cur[i]!==prev[i]){if(n===idx.length){n=-1;break}idx[n++]=i}
      if(n===0)return;
      if(n>0){const val=new C(n);for(let k=0;k<n;k++)val[k]=cur[idx[k]];const ix=idx.slice(0,n);post({t:'ov',v,idx:ix,val},[ix.buffer,val.buffer]);return}
    }
    const full=cur.slice();post({t:'ov',v,full},[full.buffer]);
  }
  function sendState(){
    const s=sim,m={t:'state',col:colOut(),rival:{...s.rival},sum:summary(),temps:s.CH.map((h,j)=>h.cells.length?chT(j):27),simRate,simT:s.simT};
    const sig=chSig();if(sig!==lastCH){lastCH=sig;m.CH=chOut()}
    const hk=s.hist.length?s.hist[s.hist.length-1].t:-1;if(hk!==lastHist){lastHist=hk;m.hist=s.hist.slice()}
    if(s.evDirty){s.evDirty=false;m.events=s.events.slice()}
    if(insp){m.insp={key:inspKey,...inspectInfo(insp),x:insp.x,y:insp.y,L:insp.L||'S'}}
    post(m);
  }
  function publish(force){
    if(!sim.W||!sim.col){flushEv();return}
    const t=now();
    if(world){flushEv();sendWorld(world);world=null;changed=true;lastTerr=t;lastState=-1e9}
    flushEv();
    if(want&&(changed||force)){
      /* v1.7.1: a single view gets partial frames (its layer only, wire.js); everything goes in split view, at least
         every 250 ms (the page's other layer and its counts stay fresh), and for 700 ms after the view changes (the
         flip animation shows the old layer for its first half) */
      const full=view==='B'||t-lastFull>=250||t-viewT<700;if(full)lastFull=t;
      const ik=inspKey?inspKey.slice(0,inspKey.indexOf(':')):null,iid=inspKey?+inspKey.slice(inspKey.indexOf(':')+1):null;
      const {buf,h}=packFrame(spare,{simRate},{view,full,kind:ik,id:iid});spare=null;want=false;changed=false;post({t:'frame',buf,h},[buf])}
    if(t-lastTerr>=100){lastTerr=t;sendTerrain();if(view==='U'||view==='B')sendOverlay('U');if((view==='S'||view==='B')&&overlay)sendOverlay('S')}   // v1.7: 'B' is the split view, both halves
    if(sim.propsDirty||t-lastProps>=2000)sendProps();
    if(sim.ugDirty)sendUg();
    if(t-lastState>=250){lastState=t;sendState()}
  }
  /* ---- the loop: ticks for the real time that passed, at most ~16 ms of work per slice, then yields so messages get in ---- */
  const mc=new MessageChannel();let queued=false,timer=0;
  mc.port1.onmessage=()=>{queued=false;slice()};
  const soon=()=>{if(!queued){queued=true;clearTimeout(timer);mc.port2.postMessage(0)}};
  function slice(){
    const t=now(),rd=Math.min(.1,(t-last)/1000);last=t;let n=0;
    if(!paused&&sim.W){
      acc+=rd*S.speed;const t0=now();
      try{while(acc>=DT){tick(DT);acc-=DT;n++;if(now()-t0>16){acc=Math.min(acc,DT*2);break}}}
      catch(e){acc=0;if(errs++<3){console.error(e);logEvent('Something went wrong in the simulation; it carried on')}}
      if(rd>0)simRate+=(n*DT/rd-simRate)*(1-Math.exp(-rd/.35));
      if(n)changed=true;
    }else simRate=0;
    try{publish(false)}catch(e){if(errs++<6)console.error(e)}
    if(paused||!sim.W){timer=setTimeout(slice,50);return}
    if(acc>=DT)soon();else{clearTimeout(timer);timer=setTimeout(slice,Math.max(1,(DT-acc)/Math.max(.5,S.speed)*1000))}
  }
  function cmd(name,args){const f=CMD[name];if(!f)throw new Error('no such command: '+name);const r=f(...(args||[]));changed=true;return r}
  port.onmessage=e=>{
    const m=e.data;let reply=null;
    try{
      switch(m.t){
        case 'boot':Object.assign(S,m.s);if(m.aspect>0)aspect=m.aspect;break;
        case 'set':CMD.settings(m.s);changed=true;break;
        case 'pause':paused=!!m.v;last=now();break;
        case 'view':if(m.v!==view)viewT=now();view=m.v;overlay=!!m.overlay;lastTerr=-1e9;break;
        case 'aspect':aspect=m.v;break;
        case 'cams':cams=m.v;break;
        case 'want':spare=m.buf||spare;want=true;if(changed)publish(true);return;
        case 'insp':inspKey=m.kind?m.kind+':'+m.id:null;insp=m.kind?findEntity(m.kind,m.id):null;lastState=-1e9;break;
        case 'cmd':{if(m.name==='restore')cams0=m.args[0].cams||null;const r=cmd(m.name,m.args);if(m.id)reply={t:'reply',id:m.id,r};break}
        case 'q':{
          let r=null;
          if(m.what==='snapshot'){cams=m.args&&m.args.cams;r=snapshot()}
          else if(m.what==='saveRec'){cams=m.args&&m.args.cams;r=packSave(snapshot())}   // a promise: answered below once packed
          else if(m.what==='tick'){for(let i=0;i<m.args.n;i++)tick(m.args.dt||DT);changed=true;r=sim.simT}
          else if(m.what==='grow'){r=growColony(m.args);changed=true}
          else if(m.what==='summary')r=summary();
          reply={t:'reply',id:m.id,r};break;
        }
      }
    }catch(err){console.error(err);if(m.id)reply={t:'reply',id:m.id,err:String(err&&err.message||err)}}
    publish(false);   // first: a new world goes out before the answer that made it
    if(reply&&reply.r&&typeof reply.r.then==='function'){const rp=reply;rp.r.then(r=>post({...rp,r},r&&r.buf?[r.buf]:[]),err=>post({t:'reply',id:rp.id,err:String(err&&err.message||err)}))}
    else if(reply)post(reply);
  };
  post({t:'hello'});slice();
}
