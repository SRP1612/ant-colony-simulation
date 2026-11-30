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
    CH:sim.CH.map(h=>({name:h.name,cx:h.cx,cy:h.cy,rx:h.rx,ry:h.ry,cells:h.cells,role:h.role,pending:!!h.pending,stress:h.stress||0})),
    worms:sim.worms.map(w=>({...w})),uFood:sim.uFood,
    ants:sim.ants.map(a=>({...a,item:a.item&&bi.has(a.item)?bi.get(a.item):-1,target:null,tendA:null,tend:0,guardP:null})),
    brood:sim.brood,corpses:sim.corpses,sdec:sim.sdec,fights:sim.fights,spots:sim.spots,hist:sim.hist,events:sim.events,digPlan:sim.digPlan,pastures:sim.pastures,
    aphids:sim.aphids.map(ap=>({...ap,p:pi.has(ap.p)?pi.get(ap.p):-1})),
    rivals:sim.rivals.map(r=>({...r,raidP:r.raidP&&pi.has(r.raidP)?pi.get(r.raidP):-1,target:null,tendA:null,tend:0})),
    beetles:sim.beetles.map(b=>({...b,engaged:false})),rival:sim.rival,
    spiders:sim.spiders.map(o=>({...o,_p:null,engaged:false})),pits:sim.pits,webs:sim.webs,   // v1.3
    col:{...sim.col,queen:ai.get(sim.col.queen),blocked:[]},
    settings:{foodRate:S.foodRate,decay:S.decay,moist:S.moist,aggr:S.aggr,map:S.map,season:S.season},
    cams:hooks.cams(),props:propsSave()};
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
  return true;
}
export function restore(d){
  checkSave(d);resetGrid();
  sim.W=d.W;sim.H=d.H;sim.N=sim.W*sim.H;sim.SC=d.SC;sim.NB4=[1,-1,sim.W,-sim.W];sim.ex=d.ex;sim.ey=d.ey;sim.entI=d.entI;
  ({home:sim.home,food:sim.food,alarm:sim.alarm,rHome:sim.rHome,rFood:sim.rFood,rAlarm:sim.rAlarm,rock:sim.rock,fAmt:sim.fAmt,fQ:sim.fQ,mound:sim.mound,soil:sim.soil,cham:sim.cham,water:sim.water,dprog:sim.dprog,tA:sim.tA,tB:sim.tB,tV:sim.tV,uV:sim.uV,origS:sim.origS,traffic:sim.traffic}=d.a);sim.roots=d.a.roots||new Uint8Array(sim.N);sim.worms=d.worms||[];sim.uFood=d.uFood||[];sim.wormE=null;
  sim.tmp=new Float32Array(sim.N);hooks.alloc();sim.aphidAt=new Int32Array(sim.N).fill(-1);
  sim.simT=d.simT;sim.nid=d.nid;sim.allocT=d.allocT;sim.tickN=d.tickN;sim.digT=d.digT;sim.digCh=d.digCh;
  sim.CH=d.CH;sim.brood=d.brood;sim.corpses=d.corpses;sim.sdec=d.sdec||[];sim.fights=d.fights||[];sim.spots=d.spots||[];sim.hist=d.hist||[];sim.events=d.events||[];sim.digPlan=d.digPlan||[];
  sim.pastures=d.pastures;sim.aphids=d.aphids.filter(ap=>ap.p>=0).map(ap=>({...ap,p:sim.pastures[ap.p]}));
  sim.rivals=d.rivals.map(r=>({...r,raidP:r.raidP>=0?sim.pastures[r.raidP]:null}));sim.beetles=d.beetles;sim.spiders=(d.spiders||[]).map(o=>({...o,_p:null}));sim.pits=d.pits||[];sim.webs=d.webs||[];sim.pmDirty=true;sim.rival={...rivalDefaults(),...d.rival};
  sim.ants=d.ants.map(a=>({...a,item:a.item>=0?sim.brood[a.item]:null}));
  sim.col={...colDefaults(),...d.col,queen:sim.ants[d.col.queen],blocked:new Set()};   // older saves: harvester ants in the forest
  if(!SPECIES[sim.col.species])sim.col.species='harvester';if(!BIOMES[sim.col.biome])sim.col.biome='forest';
  sim.col.goals=goalsClean(sim.col.goals);   // v1.3: older saves have no goals; damaged ones are trimmed, never refused
  /* v1.4: the save carries the RNG state, so a loaded colony carries on with the same random sequence; older (or damaged) ones get a fresh seed */
  if(!Number.isFinite(sim.col.seed))sim.col.seed=freshSeed();
  if(Array.isArray(d.rng)&&d.rng.length===4&&d.rng.every(Number.isFinite))setRndState(d.rng);else seedRnd(sim.col.seed);
  hooks.look(sim.col.species,sim.col.biome);
  restoreProps(d);
  ugLoad(d);
  Object.assign(S,d.settings);saveS();
  sim.fields={};sim.dirty=true;sim.lastBuild=-9;sim.nurseIn=new Int16Array(sim.CH.length);sim.evDirty=true;
  hooks.paintSurface();hooks.paintUnder();buildFields();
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
