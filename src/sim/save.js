/* Save format: snapshot() turns the world into plain data (object links become indexes), checkSave() vets it, restore() applies it. */
import {BIOMES,S,saveS,SPECIES} from '../config.js';
import {colDefaults} from './colony.js';
import {buildFields} from './fields.js';
import {goalsClean} from './goals.js';
import {hooks} from './hooks.js';
import {resetGrid} from './grid.js';
import {rivalDefaults} from './rival.js';
import {sim} from './state.js';
import {freshSeed,rndState,seedRnd,setRndState} from '../util/rng.js';
import {propsRestore,propsSave,rebuildProps,stamp,validateReach,PROPS} from '../world/props.js';
import {PV,regenWorld} from '../world/worldgen.js';
import {ugRestore,ugSave,UV} from '../world/underground.js';
/* everything a colony needs, with object links turned into indexes */
/* v1.4 worldgen: a generated surface (col.wg set) rebuilds tA/tB/tV and its base props from the seed, so the save
   leaves those three layers out and keeps only the props' changes (props.js). Older saves carry the layers as before. */
const GEN_LAYERS=['tA','tB','tV'];
export function snapshot(){return ugSnap(snapshot0())}
function snapshot0(){
  const ai=new Map(sim.ants.map((a,i)=>[a,i])),bi=new Map(sim.brood.map((b,i)=>[b,i])),pi=new Map(sim.pastures.map((p,i)=>[p,i]));
  return {v:2,W:sim.W,H:sim.H,SC:sim.SC,ex:sim.ex,ey:sim.ey,entI:sim.entI,simT:sim.simT,nid:sim.nid,allocT:sim.allocT,tickN:sim.tickN,digT:sim.digT,digCh:sim.digCh,rng:rndState(),
    a:dropGen({home:sim.home,food:sim.food,alarm:sim.alarm,rHome:sim.rHome,rFood:sim.rFood,rAlarm:sim.rAlarm,rock:sim.rock,fAmt:sim.fAmt,fQ:sim.fQ,mound:sim.mound,soil:sim.soil,cham:sim.cham,water:sim.water,dprog:sim.dprog,tA:sim.tA,tB:sim.tB,tV:sim.tV,uV:sim.uV,origS:sim.origS,traffic:sim.traffic,roots:sim.roots}),
    CH:sim.CH.map(h=>({name:h.name,cx:h.cx,cy:h.cy,rx:h.rx,ry:h.ry,cells:h.cells,role:h.role,pending:!!h.pending,stress:h.stress||0,locked:!!h.locked})),
    worms:sim.worms.map(w=>({...w})),uFood:sim.uFood,
    ants:sim.ants.map(a=>({...a,item:a.item&&bi.has(a.item)?bi.get(a.item):-1,target:null,tendA:null,tend:0,guardP:null})),
    brood:sim.brood,corpses:sim.corpses,sdec:sim.sdec,fights:sim.fights,spots:sim.spots,hist:sim.hist,events:sim.events,digPlan:sim.digPlan,pastures:sim.pastures,
    aphids:sim.aphids.map(ap=>({...ap,p:pi.has(ap.p)?pi.get(ap.p):-1})),
    rivals:sim.rivals.map(r=>({...r,raidP:r.raidP&&pi.has(r.raidP)?pi.get(r.raidP):-1,target:null,tendA:null,tend:0})),
    beetles:sim.beetles.map(b=>({...b,engaged:false})),rival:sim.rival,
    spiders:sim.spiders.map(o=>({...o,_p:null,engaged:false})),pits:sim.pits,webs:sim.webs,   // v1.3
    repletes:sim.repletes||[],sprouts:sim.sprouts||[],beacon:sim.beacon||null,   // v1.7
    col:{...sim.col,queen:ai.get(sim.col.queen),blocked:[]},
    settings:{foodRate:S.foodRate,decay:S.decay,moist:S.moist,aggr:S.aggr,map:S.map,season:S.season},
    cams:hooks.cams(),props:propsSave(),
    ...resumeSave()};   // v1.5 rival-scale: run + F, see the block below
}
function dropGen(a){if(sim.col&&sim.col.wg)for(const k of GEN_LAYERS)delete a[k];return a}
/* checks a save before any of it is applied, so a damaged or hand-edited file can never leave the farm half-replaced */
export function checkSave(d){
  const bad=m=>{throw new Error(m)};
  if(!d||typeof d!=='object')bad('not a colony');
  const W2=d.W|0,H2=d.H|0;if(!(W2>=16&&W2<=512&&H2>=16&&H2<=1024)||d.W!==W2||d.H!==H2)bad('bad map size');
  const n=W2*H2;if(!d.a||typeof d.a!=='object')bad('missing map layers');
  const gen=d.col&&Number.isInteger(d.col.wg)&&d.col.wg>0;
  for(const k of['home','food','alarm','rHome','rFood','rAlarm','rock','fAmt','fQ','mound','soil','cham','water','dprog','tA','tB','tV','uV','origS','traffic'])
    if(!(gen&&GEN_LAYERS.includes(k)&&d.a[k]==null)&&!(ugGen(d)&&UG_LAYERS.includes(k)&&d.a[k]==null)&&(!d.a[k]||d.a[k].length!==n))bad(`map layer ${k} is missing or the wrong size`);
  if(d.props!=null&&(typeof d.props!=='object'||!['all','gone','ch','dyn'].every(k=>d.props[k]==null||Array.isArray(d.props[k]))))bad('damaged props');
  if(d.a.roots&&d.a.roots.length!==n)bad('map layer roots is the wrong size');
  ugCheck(d,bad);
  for(const k of['CH','ants','brood','corpses','pastures','aphids','rivals','beetles'])if(!Array.isArray(d[k]))bad(`missing ${k}`);
  if(!d.CH.every(h=>h&&Array.isArray(h.cells)&&h.cells.every(i=>i>=0&&i<n)))bad('damaged chambers');
  if(!d.col||typeof d.col!=='object'||!(d.col.queen>=0&&d.col.queen<d.ants.length))bad('missing colony or queen');
  if(!d.ants.every(a=>a&&Number.isFinite(a.x)&&Number.isFinite(a.y)))bad('damaged ants');
  if(!d.rival||typeof d.rival!=='object')bad('missing rival');
  for(const k of['simT','entI','ex','ey'])if(!Number.isFinite(d[k]))bad(`missing ${k}`);
  for(const k of['spiders','pits','webs'])if(d[k]!=null&&!(Array.isArray(d[k])&&d[k].every(o=>o&&Number.isFinite(o.x)&&Number.isFinite(o.y))))bad(`damaged ${k}`);   // v1.3, optional in older saves
  for(const k of['repletes','sprouts'])if(d[k]!=null&&!(Array.isArray(d[k])&&d[k].every(o=>o&&Number.isInteger(o.x)&&Number.isInteger(o.y)&&o.x>=0&&o.x<W2&&o.y>=0&&o.y<H2)))bad(`damaged ${k}`);   // v1.7, optional in older saves
  return true;
}
export function restore(d){
  checkSave(d);d=cloneSave(d);resetGrid();   // v1.5 rival-scale: the sim never runs on the caller's copy, so the same save restores the same way twice
  sim.W=d.W;sim.H=d.H;sim.N=sim.W*sim.H;sim.SC=d.SC;sim.NB4=[1,-1,sim.W,-sim.W];sim.ex=d.ex;sim.ey=d.ey;sim.entI=d.entI;
  ({home:sim.home,food:sim.food,alarm:sim.alarm,rHome:sim.rHome,rFood:sim.rFood,rAlarm:sim.rAlarm,rock:sim.rock,fAmt:sim.fAmt,fQ:sim.fQ,mound:sim.mound,soil:sim.soil,cham:sim.cham,water:sim.water,dprog:sim.dprog,tA:sim.tA,tB:sim.tB,tV:sim.tV,uV:sim.uV,origS:sim.origS,traffic:sim.traffic}=d.a);sim.roots=d.a.roots||new Uint8Array(sim.N);sim.worms=d.worms||[];sim.uFood=d.uFood||[];sim.wormE=null;
  sim.tmp=new Float32Array(sim.N);hooks.alloc();sim.aphidAt=new Int32Array(sim.N).fill(-1);
  sim.simT=d.simT;sim.nid=d.nid;sim.allocT=d.allocT;sim.tickN=d.tickN;sim.digT=d.digT;sim.digCh=d.digCh;
  sim.CH=d.CH;for(const h of sim.CH)h.locked=!!h.locked;sim.brood=d.brood;sim.corpses=d.corpses;sim.sdec=d.sdec||[];sim.fights=d.fights||[];sim.spots=d.spots||[];sim.hist=d.hist||[];sim.events=d.events||[];sim.digPlan=d.digPlan||[];
  sim.pastures=d.pastures;sim.aphids=(d.run?d.aphids:d.aphids.filter(ap=>ap.p>=0)).map(ap=>({...ap,p:ap.p>=0?sim.pastures[ap.p]:null}));   // v1.5: with a run block, an aphid whose pasture is gone keeps it (run links it)
  sim.rivals=d.rivals.map(r=>({...r,raidP:r.raidP>=0?sim.pastures[r.raidP]:null}));sim.beetles=d.beetles;sim.spiders=(d.spiders||[]).map(o=>({...o,_p:null}));sim.pits=d.pits||[];sim.webs=d.webs||[];sim.pmDirty=true;
  sim.repletes=(d.repletes||[]).map(r=>({kind:'replete',id:r.id,x:r.x,y:r.y,ch:r.ch,amt:Number.isFinite(r.amt)?r.amt:0,max:r.max||8,L:'U'}));sim.sprouts=d.sprouts||[];   // v1.7
  {const b=d.beacon;sim.beacon=b&&(b.kind==='trail'||b.kind==='rally')&&Number.isFinite(b.x)&&Number.isFinite(b.y)&&Number.isFinite(b.t)?b:null}sim.rival=withDefaults(d.rival,rivalDefaults());
  sim.ants=d.ants.map(a=>({...a,item:a.item>=0?sim.brood[a.item]:null}));
  sim.col={...withDefaults(d.col,colDefaults()),queen:sim.ants[d.col.queen],blocked:new Set()};   // older saves: harvester ants in the forest
  if(!SPECIES[sim.col.species])sim.col.species='harvester';if(!BIOMES[sim.col.biome])sim.col.biome='forest';
  sim.col.goals=goalsClean(sim.col.goals);   // v1.3: older saves have no goals; damaged ones are trimmed, never refused
  /* v1.4: the save carries the RNG state, so a loaded colony carries on with the same random sequence; older (or damaged) ones get a fresh seed */
  if(!Number.isFinite(sim.col.seed))sim.col.seed=freshSeed();
  if(Array.isArray(d.rng)&&d.rng.length===4&&d.rng.every(Number.isFinite))setRndState(d.rng);else seedRnd(sim.col.seed);
  hooks.look(sim.col.species,sim.col.biome);
  restoreProps(d);
  ugLoad(d);
  Object.assign(S,d.settings);saveS();
  sim.fields={};sim.dirty=true;sim.lastBuild=-9;sim.nurseIn=new Int16Array(sim.CH.length);sim.evDirty=true;sim.glAcc=0;
  const resumed=resumeRestore(d);   // v1.5 rival-scale: timers, links and fields; older saves rebuild the fields as before
  hooks.paintSurface();hooks.paintUnder();if(!resumed)buildFields();
  hooks.restored(d);   // the page: offscreen canvases, saved cameras, inspector, sliders
}
/* v1.4 worldgen: props and the generated layers. A save made by an older generator version gets today's surface:
   the old obstacle footprints are lifted, the new ones stamped and checked, and only its seasonal props are kept. */
function restoreProps(d){
  const wg=sim.col.wg,gen=Number.isInteger(wg)&&wg>0;
  if(!gen){propsRestore(d.props,null);return}
  const need=!(d.a.tA&&d.a.tA.length===sim.N);
  if(wg===PV){propsRestore(d.props,regenWorld(need));return}
  for(let i=0;i<sim.N;i++)if(sim.rock[i]===2)sim.rock[i]=0;
  sim.col.wg=PV;const base=regenWorld(need);if(!need){/* keep the saved layers */}
  propsRestore({dyn:d.props&&d.props.dyn},base);for(const p of sim.props)if(PROPS[p.k].block)stamp(p);validateReach();rebuildProps();
}

/* ===================== v1.5 rival-scale: resume state (feat/rival-scale) =====================
   Everything a load used to miss, so that save -> load -> continue runs exactly like just continuing (the drift test in
   tools/test/drift.js). It lives in two keys of its own, `run` (plain data) and `F` (the navigation fields, as grids that
   savefile.js packs like `a`), and leaves every older key byte-identical, so the golden hashes (which leave run and F
   out) did not change. Older saves have neither and load as before.
   - glAcc: the goals' once-a-second timer; lastBuild and dirty: when the fields were last rebuilt and whether they are due
   - F: the fields themselves. They can be stale by design (a rebuild waits for `dirty` and the 0.35 s throttle, and the
     brood field follows chamber temperatures without `dirty`), so a rebuild on load gave different routes
   - aphidAt: the cell -> aphid lookup, rebuilt only every 5th tick
   - nurseIn: nurses per chamber, counted in the ant loop and read by the brood step of the next tick
   - wormE (the exposed earthworm the nest swarms) and col.blocked (cells the Block tool is drawing over)
   - object links: ants' and rivals' fight target, tended aphid and the soldiers' guarded pasture, plus `tend` (snapshot()
     writes them as null/0 for the golden format), beetles' and spiders' `engaged`, spiders' prey. A link to something no
     longer in a list (a rival that went home, a dead beetle still being bitten) is kept as a detached copy, as in the sim
   - km: which of those keys an ant or rival did not have yet, so a loaded object keeps the same keys in the same order */
const LINKS=['target','tendA','guardP','item','_p','raidP','p'],KEYS=['item','target','tendA','tend','guardP','_p','engaged','raidP'];
const withDefaults=(o,def)=>{const r={...o};for(const k in def)if(!(k in r))r[k]=def[k];return r};   // keeps the saved key order
const cloneSave=d=>typeof structuredClone==='function'?structuredClone(d):d;
/* aphidAt (cell -> aphid index) is rebuilt every 5th tick, so between rebuilds it can be out of date: it is saved as it is */
function aphidAtSave(){const o=[],A=sim.aphidAt;if(A)for(let j=0;j<A.length;j++)if(A[j]>=0)o.push([j,A[j]]);return o}
function resumeSave(){
  const M=new Map(),put=(arr,k)=>{if(arr)for(let i=0;i<arr.length;i++)M.set(arr[i],k+i)};
  put(sim.ants,'a');put(sim.rivals,'r');put(sim.beetles,'b');put(sim.spiders,'s');put(sim.worms,'w');put(sim.aphids,'f');put(sim.pastures,'p');put(sim.brood,'B');
  const ghosts=[],enc=o=>{let c=M.get(o);if(c===undefined){c='g'+ghosts.length;M.set(o,c);const g={...o};for(const k of LINKS)if(k in g)g[k]=null;ghosts.push(g)}return c};
  const ent=[];
  for(const [arr,k,extra] of [[sim.ants,'a',['tend']],[sim.rivals,'r',['tend']],[sim.beetles,'b',['engaged']],[sim.spiders,'s',['engaged']],[sim.aphids,'f',[]]]){
    if(!arr)continue;
    for(let i=0;i<arr.length;i++){const o=arr[i];let e=null,km=0;
      for(const l of LINKS){const v=o[l];if(v&&typeof v==='object')(e||(e={}))[l]=enc(v)}
      for(const x of extra)if(o[x]!==undefined&&o[x]!==0&&o[x]!==false)(e||(e={}))[x]=o[x];
      if(k==='a'||k==='r')KEYS.forEach((x,j)=>{if(!(x in o))km|=1<<j});
      if(km)(e||(e={})).km=km;
      if(e)ent.push([k+i,e]);
    }
  }
  const F={};for(const [key,v] of Object.entries(sim.fields||{}))F[key]=v?v.slice():null;
  return{run:{v:1,glAcc:sim.glAcc||0,lastBuild:sim.lastBuild,dirty:!!sim.dirty,nurseIn:Array.from(sim.nurseIn||[]),wormE:sim.wormE?(M.get(sim.wormE)||null):null,
    blocked:sim.col&&sim.col.blocked?[...sim.col.blocked]:[],ent,ghosts,aphidAt:aphidAtSave()},F};
}
/* applies `run` and `F` after restore() has rebuilt the lists; false for an older save (no run block), which then rebuilds its fields */
function resumeRestore(d){
  const r=d.run;if(!r||typeof r!=='object'||r.v!==1||!d.F||typeof d.F!=='object')return false;
  const L={a:sim.ants,r:sim.rivals,b:sim.beetles,s:sim.spiders,w:sim.worms,f:sim.aphids,p:sim.pastures,B:sim.brood,g:Array.isArray(r.ghosts)?r.ghosts:[]};
  const dec=c=>{if(typeof c!=='string')return null;const arr=L[c[0]];return arr&&arr[+c.slice(1)]||null};
  for(const [key,v] of Object.entries(d.F))if(v!=null&&!(ArrayBuffer.isView(v)&&v.length===sim.N))return false;   // damaged fields: rebuild instead
  if(Number.isFinite(r.glAcc))sim.glAcc=r.glAcc;
  if(Array.isArray(r.nurseIn)&&r.nurseIn.length===sim.CH.length)sim.nurseIn=Int16Array.from(r.nurseIn);
  if(Array.isArray(r.aphidAt))for(const [j,i] of r.aphidAt)if(j>=0&&j<sim.N)sim.aphidAt[j]=i;
  if(Array.isArray(r.blocked))sim.col.blocked=new Set(r.blocked.filter(Number.isInteger));
  sim.wormE=dec(r.wormE);
  for(const e of Array.isArray(r.ent)?r.ent:[]){
    if(!Array.isArray(e)||typeof e[0]!=='string'||!e[1])continue;const o=dec(e[0]);if(!o)continue;const x=e[1];
    for(const l of LINKS)if(l in x)o[l]=dec(x[l]);
    for(const k of ['tend','engaged'])if(k in x)o[k]=x[k];
    if(x.km)KEYS.forEach((k,j)=>{if(x.km&1<<j)delete o[k]});
  }
  sim.fields=d.F;sim.dirty=!!r.dirty;sim.lastBuild=Number.isFinite(r.lastBuild)?r.lastBuild:-9;
  if(sim.col.checkBypass&&!sim.dirty){/* nothing: buildFields would run bypass() at the next rebuild, as on the running path */}
  return true;
}

/* ===================== v1.5 underground (feat/underground) =====================
   A world whose underground this generator version made (col.ugv === UV, not an upgraded older save) rebuilds its strata
   (origS) and soil brightness (uV) from the seed, so the save leaves them out; the buried things save only their state
   changes (world/underground.js ugSave). Older saves carry the layers as before and get today's buried things on load. */
const UG_LAYERS=['uV','origS'];
const ugGen=d=>!!(d&&d.col&&d.col.ugv===UV&&!d.col.ugOld);
function ugSnap(d){d.ug=ugSave();if(ugGen(d))for(const k of UG_LAYERS)delete d.a[k];return d}
function ugCheck(d,bad){
  if(d.ug!=null&&(typeof d.ug!=='object'||!['rv','fd','gone'].every(k=>d.ug[k]==null||Array.isArray(d.ug[k]))))bad('damaged underground');
  if(ugGen(d)&&!d.ug)bad('missing underground');
}
function ugLoad(d){
  const n=sim.N,has=k=>!!(d.a[k]&&d.a[k].length===n);
  ugRestore(d.ug,{uV:has('uV'),origS:has('origS')});
}
/* ===================== end v1.5 underground ===================== */
