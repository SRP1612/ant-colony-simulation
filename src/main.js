/* Entry point: installs the page's side of the sim hooks, runs the UI setups, window.antsim, boot and the frame loop. */
import './settings.js';   // first: loads the stored settings before any module reads S
import {AudioManager} from './audio.js';
import {PRED,PRESETS,S,saveS} from './config.js';
import {cams,layout,resetCam,size} from './render/camera.js';
import {allocPaint,makeOffscreen,paintCell,paintSurface,paintUnder} from './render/paint.js';
import {render} from './render/render.js';
import {setSource} from './render/layers.js';
import {cmd,getSnapshot,localSource,mode,pump,query,restoreSave,source,startWorker} from './bridge.js';
import {growColony} from './sim/debug.js';
import {SpriteManager} from './render/sprites.js';
import {tick} from './sim/colony.js';
import {GOALS,goalsState} from './sim/goals.js';
import {hooks} from './sim/hooks.js';
import {snapshot} from './sim/save.js';
import {logEvent,sim} from './sim/state.js';
import {$,stage} from './ui/dom.js';
import {ALERTS,checkAlerts,coachStart,glAl,goalReached,goalsChanged,goalsReset,openGoals,raiseAlert,syncGoalsBtn} from './ui/goals.js';
import {buzz,setSpeed,syncJump,syncMute,syncSpeed,toast} from './ui/hud.js';
import {closeInsp,openInsp} from './ui/inspector.js';
import {applyPack,drawPreview,updatePackStatus} from './ui/pack.js';
import {syncHaptic,syncMap,syncSeason,syncSliders} from './ui/sheet.js';
import {activeSlot,bootSlots,firstRun,ioText,loadSlot,saveSlot,slotMeta,updateSlotUI} from './ui/slots.js';
import {stats,statsText} from './ui/stats.js';
import {setOverlay,syncDock} from './ui/tools.js';
import {DT} from './util/math.js';
import {page} from './view.js';
import {setup as setup_stats} from './ui/stats.js';
import {setup as setup_inspector} from './ui/inspector.js';
import {setup as setup_sheet} from './ui/sheet.js';
import {setup as setup_hud} from './ui/hud.js';
import {setup as setup_tools} from './ui/tools.js';
import {setup as setup_pack} from './ui/pack.js';
import {setup as setup_slots} from './ui/slots.js';
import {setup as setup_goals} from './ui/goals.js';
import {drawMini,setup as setup_mini} from './ui/minimap.js';
import {openTitle,setup as setup_title,titleWanted} from './ui/title.js';
/* the page's UI modules: their top-level statements run here, in the order they had in the single-file game */
setup_stats();setup_inspector();setup_sheet();setup_hud();setup_tools();setup_pack();setup_slots();setup_goals();setup_mini();setup_title();
window.SpriteManager=SpriteManager;
window.AudioManager=AudioManager;
/* window.antsim: test and debug hooks. Commands go through the bridge, so they work in both modes; tick, snapshot and
   restoreForTest are for local mode (tests run there), grow and query work in both. */
const C=n=>(...a)=>cmd(n,...a);
window.antsim={get statsText(){return statsText},fieldsDbg:()=>sim.fields,get perf(){return{fps,simRate:page.simRate,worker:mode.worker}},S,PRESETS,get extra(){return{worms:sim.worms,uFood:sim.uFood,roots:sim.roots,wormE:sim.wormE}},
  collapse:C('collapse'),stability:C('stability'),launchRaid:C('launchRaid'),rivalDefeated:C('rivalDefeated'),refoundRival:C('refoundRival'),
  saveSlot:k=>saveSlot(k),loadSlot:k=>loadSlot(k),get slot(){return{activeSlot,slotMeta}},snapshot:()=>mode.worker?getSnapshot():snapshot(),restoreForTest:d=>restoreSave(d),inspect:o=>openInsp(o),openTitle:()=>openTitle(),get audio(){return AudioManager},
  get state(){return{ants:sim.ants,brood:sim.brood,col:sim.col,CH:sim.CH,simT:sim.simT,rivals:sim.rivals,rival:sim.rival,W:sim.W,H:sim.H,cams,aphids:sim.aphids,pastures:sim.pastures,beetles:sim.beetles,spots:sim.spots,hist:sim.hist,digPlan:sim.digPlan}},
  tick:dt=>{if(mode.worker)throw new Error('antsim.tick: the sim runs in a worker (open with ?worker=0)');tick(dt)},setSpeed,init:C('init'),openInsp,blockCell:C('blockCell'),handCarve:C('handCarve'),bypass:C('bypass'),setView:v=>{if(v!==page.view)$('#flip').click()},
  get mode(){return{worker:mode.worker,error:mode.error}},query,
  /* founds a seeded colony on a map and grows it to n ants (perf tests); resolves once the page has the new world */
  async grow(o){if(!mode.worker){const r=growColony(o);return{...r,worker:false}}const r=await query('grow',o);await new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res)));return{...r,worker:true}}};
Object.defineProperty(window.antsim,'ioText',{get:()=>ioText});
Object.defineProperty(window.antsim,'pred',{get(){return{spiders:sim.spiders,pits:sim.pits,webs:sim.webs,PRED}}});
/* v1.7 keeper tools and the split view (share_ui_check.js) */
Object.assign(window.antsim,{beacon:C('beacon'),orderRaid:C('orderRaid'),setChamberRole:C('setChamberRole'),toggleChamberLock:C('toggleChamberLock'),sandbox:C('sandbox'),page,
  get extra7(){return{repletes:sim.repletes,sprouts:sim.sprouts,beacon:sim.beacon}}});
Object.assign(window.antsim,{spawnSpider:C('spawnSpider'),placePit:C('placePit'),setPredators:C('setPredators'),fillPitAt:C('fillPitAt'),spinWeb:C('spinWeb')});
Object.defineProperty(window.antsim,'goals',{get:()=>({total:GOALS.length,done:{...goalsState().done},m:{...goalsState().m}})});
Object.defineProperty(window.antsim,'headless',{get:()=>sim.headless,set:v=>{sim.headless=!!v}});
window.antsim.goalsUI={openGoals,raiseAlert:id=>raiseAlert(ALERTS.find(a=>a.id===id)),coachStart,checkGoals:C('checkGoals'),alerts:glAl};
/* ===================== loop ===================== */
/* the page's side of the sim hooks (see hooks) */
Object.assign(hooks,{toast,buzz,audio:AudioManager,paintSurface,paintUnder,paintCell,alloc:allocPaint,
  look(sp,bi){SpriteManager.species=sp;SpriteManager.setBiome(bi)},
  aspect(){const r=stage.getBoundingClientRect();return(r.height||680)/(r.width||390)},
  newColony(){closeInsp();makeOffscreen();resetCam('S');resetCam('U');layout();syncDock();syncJump()},   // v1.7: the food tool follows the species (leaves for leafcutters)
  restored(d){makeOffscreen();if(d.cams){Object.assign(cams.S,d.cams.S);Object.assign(cams.U,d.cams.U)}layout();closeInsp();page.camAnim=null;syncSliders();syncMap();syncSeason();syncDock();syncJump()},
  cams:()=>JSON.parse(JSON.stringify(cams)),
  goalsReset,goalsSync:syncGoalsBtn,goalsChanged,goalReached,alerts:checkAlerts});
/* which mode: ?worker=1 or ?worker=0 decides; otherwise the worker when the browser has module workers, except under
   automation (navigator.webdriver: the tests drive the sim directly). Any failure to start falls back to local mode. */
const wq=new URLSearchParams(location.search).get('worker');
const useWorker=wq==='1'||(wq!=='0'&&!navigator.webdriver&&typeof Worker==='function');
const makeWorker=()=>new Worker(new URL('./sim/worker.js',import.meta.url),{type:'module'});
async function boot(){
  setSource(localSource);
  if(useWorker&&await startWorker(makeWorker,saveS))setSource(source);
  else if(useWorker)console.warn('Ant colony: running without a worker:',mode.error);
  cmd('init');
  size();
  setOverlay(S.overlay);
  syncSpeed();
  syncMap();
  syncSeason();
  syncDock();
  syncMute();
  syncHaptic();
  syncJump();
  updateSlotUI();
  const slotsReady=bootSlots();
  {let saved=null;try{saved=JSON.parse(localStorage.getItem('antsim-pack')||'null')}catch(e){}
   if(saved)applyPack(saved);else{updatePackStatus();drawPreview();fetch('assets.json').then(r=>r.ok?r.json():null).then(p=>{if(p)applyPack(p)}).catch(()=>{})}}
  requestAnimationFrame(frame);
  const hello=()=>{if(!coachStart(false)&&(firstRun||!activeSlot))toast('Colony founded. Tap “Underground” to see the nest')};   // v1.3: first run gets the 3-step coach instead
  if(titleWanted)slotsReady.then(()=>openTitle(()=>setTimeout(hello,400)));   // v1.6: the title screen first; the coach once it closes
  else setTimeout(hello,900);
}
let last=performance.now(),acc=0,fpsN=0,fpsT=last;
export let fps=60;
let statT=0;
let loopErr=0;
function frame(now){
  requestAnimationFrame(frame);   // schedule first: one bad frame must never stop the farm for good
  const rd=Math.min(.1,(now-last)/1000);last=now;
  try{
    if(mode.worker){   // the worker ticks; this page only draws the newest frame it sent
      pump();if(!sim.W||!sim.col)return;
    }else if(!page.paused){
      acc+=rd*S.speed;const t0=performance.now();let n=0;
      while(acc>=DT){tick(DT);acc-=DT;n++;if(n>=48||performance.now()-t0>11){acc=Math.min(acc,DT*2);break}} // frame budget keeps rendering smooth
      if(rd>0)page.simRate+=(n*DT/rd-page.simRate)*.05;
    }
    render(now);drawMini(now);
    fpsN++;if(now-fpsT>=1000){fps=Math.round(fpsN*1000/(now-fpsT));fpsN=0;fpsT=now}
    if(now-statT>500){statT=now;stats(fps)}
  }catch(e){acc=0;if(loopErr++<3){console.error(e);logEvent('Something went wrong in the simulation; it carried on')}}
}
boot();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
