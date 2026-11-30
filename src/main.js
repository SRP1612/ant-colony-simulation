/* Entry point: installs the page's side of the sim hooks, runs the UI setups, window.antsim, boot and the frame loop. */
import {AudioManager} from './audio.js';
import {PRED,PRESETS,S} from './config.js';
import {cams,layout,resetCam,size} from './render/camera.js';
import {allocPaint,makeOffscreen,paintCell,paintSurface,paintUnder} from './render/paint.js';
import {render} from './render/render.js';
import {setSource} from './render/layers.js';
import {localSource} from './bridge.js';
import {SpriteManager} from './render/sprites.js';
import {init,tick} from './sim/colony.js';
import {blockCell,bypass,collapse,handCarve,stability} from './sim/dig.js';
import {checkGoals,GOALS,goalsState} from './sim/goals.js';
import {hooks} from './sim/hooks.js';
import {fillPitAt,placePit,setPredators,spawnSpider,spinWeb} from './sim/predators.js';
import {launchRaid,refoundRival,rivalDefeated} from './sim/rival.js';
import {restore,snapshot} from './sim/save.js';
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
/* the page's UI modules: their top-level statements run here, in the order they had in the single-file game */
setup_stats();setup_inspector();setup_sheet();setup_hud();setup_tools();setup_pack();setup_slots();setup_goals();
window.SpriteManager=SpriteManager;
window.AudioManager=AudioManager;
window.antsim={get statsText(){return statsText},fieldsDbg:()=>sim.fields,get perf(){return{fps,simRate:page.simRate}},S,PRESETS,get extra(){return{worms:sim.worms,uFood:sim.uFood,roots:sim.roots,wormE:sim.wormE}},collapse,stability,launchRaid,rivalDefeated,refoundRival,saveSlot:k=>saveSlot(k),loadSlot:k=>loadSlot(k),get slot(){return{activeSlot,slotMeta}},snapshot,restoreForTest:d=>restore(d),inspect:o=>openInsp(o),get audio(){return AudioManager},get state(){return{ants:sim.ants,brood:sim.brood,col:sim.col,CH:sim.CH,simT:sim.simT,rivals:sim.rivals,rival:sim.rival,W:sim.W,H:sim.H,cams,aphids:sim.aphids,pastures:sim.pastures,beetles:sim.beetles,spots:sim.spots,hist:sim.hist,digPlan:sim.digPlan}},tick,setSpeed,init,openInsp,blockCell,handCarve,bypass,setView:v=>{if(v!==page.view)$('#flip').click()}};
Object.defineProperty(window.antsim,'ioText',{get:()=>ioText});
Object.defineProperty(window.antsim,'pred',{get(){return{spiders:sim.spiders,pits:sim.pits,webs:sim.webs,PRED}}});
Object.assign(window.antsim,{spawnSpider,placePit,setPredators,fillPitAt,spinWeb});
Object.defineProperty(window.antsim,'goals',{get:()=>({total:GOALS.length,done:{...goalsState().done},m:{...goalsState().m}})});
Object.defineProperty(window.antsim,'headless',{get:()=>sim.headless,set:v=>{sim.headless=!!v}});
window.antsim.goalsUI={openGoals,raiseAlert:id=>raiseAlert(ALERTS.find(a=>a.id===id)),coachStart,checkGoals,alerts:glAl};
/* ===================== loop ===================== */
/* the page's side of the sim hooks (see hooks) */
Object.assign(hooks,{toast,buzz,audio:AudioManager,paintSurface,paintUnder,paintCell,alloc:allocPaint,
  look(sp,bi){SpriteManager.species=sp;SpriteManager.setBiome(bi)},
  aspect(){const r=stage.getBoundingClientRect();return(r.height||680)/(r.width||390)},
  newColony(){closeInsp();makeOffscreen();resetCam('S');resetCam('U');layout()},
  restored(d){makeOffscreen();if(d.cams){Object.assign(cams.S,d.cams.S);Object.assign(cams.U,d.cams.U)}layout();closeInsp();page.camAnim=null;syncSliders();syncMap();syncSeason()},
  cams:()=>JSON.parse(JSON.stringify(cams)),
  goalsReset,goalsSync:syncGoalsBtn,goalsChanged,goalReached,alerts:checkAlerts});
setSource(localSource);
init();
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
bootSlots();
{let saved=null;try{saved=JSON.parse(localStorage.getItem('antsim-pack')||'null')}catch(e){}
 if(saved)applyPack(saved);else{updatePackStatus();drawPreview();fetch('assets.json').then(r=>r.ok?r.json():null).then(p=>{if(p)applyPack(p)}).catch(()=>{})}}
let last=performance.now(),acc=0,fpsN=0,fpsT=last;
export let fps=60;
let statT=0;
let loopErr=0;
function frame(now){
  requestAnimationFrame(frame);   // schedule first: one bad frame must never stop the farm for good
  const rd=Math.min(.1,(now-last)/1000);last=now;
  try{
    if(!page.paused){
      acc+=rd*S.speed;const t0=performance.now();let n=0;
      while(acc>=DT){tick(DT);acc-=DT;n++;if(n>=48||performance.now()-t0>11){acc=Math.min(acc,DT*2);break}} // frame budget keeps rendering smooth
      if(rd>0)page.simRate+=(n*DT/rd-page.simRate)*.05;
    }
    render(now);
    fpsN++;if(now-fpsT>=1000){fps=Math.round(fpsN*1000/(now-fpsT));fpsN=0;fpsT=now}
    if(now-statT>500){statT=now;stats(fps)}
  }catch(e){acc=0;if(loopErr++<3){console.error(e);logEvent('Something went wrong in the simulation; it carried on')}}
}
requestAnimationFrame(frame);
setTimeout(()=>{if(!coachStart(false)&&(firstRun||!activeSlot))toast('Colony founded. Tap “Underground” to see the nest')},900);   // v1.3: first run gets the 3-step coach instead
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
