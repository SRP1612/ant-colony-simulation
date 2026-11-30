/* The tool dock and touch input: tools, pan and pinch-zoom, taps that open the inspector. */
import {AudioManager} from '../audio.js';
import {S,saveS} from '../config.js';
import {cams,clampCam,k,kfit,ox,oy,setCam,size,updateFit} from '../render/camera.js';
import * as camMod from '../render/camera.js';
import {cmd} from '../bridge.js';
import {sim} from '../sim/state.js';
import {$,cv,stage} from './dom.js';
import {buzz,exitPhoto,syncJump,toast} from './hud.js';
import {chamberInspObj,closeInsp,insp,openInsp,propInspObj,repleteInspObj,rivalInspObj,ugInspObj} from './inspector.js';
import {clamp} from '../util/math.js';
import {propHit} from '../world/props.js';
import {ugHit} from '../world/underground.js';
import {page} from '../view.js';
export let foodType=1;   // 1 seeds, 2 berries, 4 leaves (v1.7: what leafcutters drop instead of seeds)
export let tempMode=1;
export let nudgeMode=0;   // v1.7, surface only: 0 Nudge (alarm scent), 1 Trail beacon, 2 Rally banner
/* v1.7 split view: which pane a pointer is over (the graphics stream's camera.viewAt; one pane before it lands) */
const pickView=clientY=>camMod.viewAt?camMod.viewAt(clientY):page.view;
const paneOf=v=>camMod.viewBounds?camMod.viewBounds(v):{y0:0,h:cv.height};
/* touching or zooming the other pane of the split view makes it the active one */
function pickPane(e){if(!page.split)return;const v=pickView(e.clientY);if(v!==page.view){page.view=v;page.camAnim=null;$('#flipTo').textContent=v==='S'?'Underground':'Surface';syncDock();syncJump();updateFit()}}
export const toolBtns=[...document.querySelectorAll('[data-tool]')];
const foodIcon=$('#foodIcon'),SEED_SVG=foodIcon.innerHTML,BERRY_SVG='<rect x="3" y="0" width="1" height="2" fill="#5f8f3a"/><rect x="4" y="1" width="2" height="1" fill="#7fb24a"/><rect x="2" y="2" width="4" height="5" fill="#c72c2c"/><rect x="1" y="3" width="6" height="3" fill="#c72c2c"/><rect x="2" y="3" width="1" height="1" fill="#ff8a80"/>';
const LEAF_SVG='<rect x="4" y="0" width="3" height="1" fill="#7fc24a"/><rect x="2" y="1" width="5" height="2" fill="#5fa83a"/><rect x="1" y="3" width="5" height="2" fill="#5fa83a"/><rect x="1" y="5" width="3" height="1" fill="#4a8a2c"/><rect x="0" y="6" width="2" height="1" fill="#8a6440"/><rect x="2" y="4" width="1" height="1" fill="#a6dc6a"/><rect x="3" y="3" width="1" height="1" fill="#a6dc6a"/><rect x="4" y="2" width="1" height="1" fill="#a6dc6a"/><rect x="5" y="1" width="1" height="1" fill="#a6dc6a"/>';
const leafy=()=>!!(sim.col&&sim.col.species==='leafcutter');
/* the food tool: leafcutters cut leaves (they ignore seeds), every other species gathers seeds; berries for all */
function syncFood(){
  if(leafy()&&foodType===1)foodType=4;else if(!leafy()&&foodType===4)foodType=1;
  const lbl=foodType===2?'Berries':foodType===4?'Leaves':'Seeds',svg=foodType===2?BERRY_SVG:foodType===4?LEAF_SVG:SEED_SVG;
  const el=$('#foodLbl');if(el.textContent!==lbl){el.textContent=lbl;foodIcon.innerHTML=svg}
}
/* the nudge tool's face: Nudge, or on the surface the beacon it plants */
const NUDGE_SVG=['<rect x="3" y="3" width="2" height="2" fill="#ff5a44"/><rect x="3" y="0" width="2" height="2" fill="#ff5a44"/><rect x="3" y="6" width="2" height="2" fill="#ff5a44"/><rect x="0" y="3" width="2" height="2" fill="#ff5a44"/><rect x="6" y="3" width="2" height="2" fill="#ff5a44"/>',
  '<rect x="2" y="0" width="1" height="8" fill="#8a6440"/><rect x="3" y="0" width="4" height="3" fill="#f1c75b"/><rect x="3" y="1" width="2" height="1" fill="#fff3c4"/><rect x="1" y="7" width="3" height="1" fill="#5b4230"/>',
  '<rect x="2" y="0" width="1" height="8" fill="#8a6440"/><rect x="3" y="0" width="4" height="3" fill="#e0553f"/><rect x="5" y="1" width="2" height="1" fill="#f1c75b"/><rect x="1" y="7" width="3" height="1" fill="#5b4230"/>'];
export const nudgeNow=()=>page.view==='S'?nudgeMode:0;
function syncNudge(){const m=nudgeNow(),lbl=['Nudge','Trail','Rally'][m],el=$('#nudgeLbl');if(el.textContent!==lbl){el.textContent=lbl;$('#nudgeIcon').innerHTML=NUDGE_SVG[m]}}
function syncTemp(){const col2=tempMode>0?'#ff9a3c':'#5aa8ff',hi=tempMode>0?'#ffd9a8':'#cfe6ff';$('#tempIcon').innerHTML=`<rect x="3" y="0" width="2" height="6" fill="${col2}"/><rect x="2" y="5" width="4" height="3" fill="${col2}"/><rect x="3" y="1" width="1" height="3" fill="${hi}"/>`;$('#tempLbl').textContent=tempMode>0?'Warm':'Cool'}
export function syncDock(){
  const U=page.view==='U';
  document.querySelectorAll('.sTool').forEach(b=>b.hidden=U);document.querySelectorAll('.uTool').forEach(b=>b.hidden=!U);
  if(page.tool&&document.querySelector(`[data-tool="${page.tool}"]`).hidden){page.tool=null;toolBtns.forEach(x=>x.setAttribute('aria-pressed','false'))}
  $('#rainLbl').textContent=U?'Rain':'Rainburst';$('#trailsLbl').textContent=U?'Heat':'Trails';
  syncFood();syncNudge();
  legend.hidden=!(S.overlay&&!U);$('#legendU').hidden=!(S.overlay&&U);
}
const trails=$('#tTrails'),legend=$('#legend');
export const setOverlay=v=>{S.overlay=v;trails.setAttribute('aria-pressed',String(v));legend.hidden=!(v&&page.view==='S');$('#legendU').hidden=!(v&&page.view==='U');saveS()};
/* ===================== touch: tools, pan, pinch-zoom ===================== */
let painting=false,lastG=null,erase=false,nudgeT=0,gest=null;
const ptrs=new Map();
function canvasXY(cx,cy){const r=cv.getBoundingClientRect();return{x:(cx-r.left)*cv.width/r.width,y:(cy-r.top)*cv.height/r.height}}
function toGrid(e){setCam(page.view);const p=canvasXY(e.clientX,e.clientY);return{x:(p.x-ox)/k,y:(p.y-oy)/k}}
function applyTool(g,first){
  const x=g.x|0,y=g.y|0;if(x<1||y<1||x>=sim.W-1||y>=sim.H-1)return;
  if(page.tool==='nudge'&&nudgeNow()>0){   // v1.7: plant a Keeper beacon, or tap the one standing to pull it up
    if(!first)return;const b=sim.beacon;
    if(b&&Math.hypot(b.x-g.x,b.y-g.y)<2.5)cmd('beacon',null);else cmd('beacon',nudgeMode===1?'trail':'rally',g.x,g.y);
    buzz(12);return;
  }
  if(page.tool==='nudge'){
    const now=performance.now();if(!first&&now-nudgeT<250)return;nudgeT=now;
    cmd('nudge',page.view,g.x,g.y);AudioManager.play('alarm');buzz(12);return;
  }
  if(page.view==='U'){
    if(page.tool==='carve'){cmd('carve',x,y,first);return}
    if(page.tool==='block'){cmd('block',x,y);if(first){AudioManager.play('cavein');buzz(18)}return}
    if(page.tool==='temp'){const l=sim.spots[sim.spots.length-1];if(first||!l||Math.hypot(l.x-g.x,l.y-g.y)>3){cmd('temp',g.x,g.y,tempMode,true);AudioManager.play('heat')}return}
    if(first)toast('Flip to the surface to use this tool');return;
  }
  if(page.tool==='carve'||page.tool==='block'||page.tool==='temp')return;
  if(page.tool==='food')cmd('food',g.x,g.y,foodType);
  else if(page.tool==='rock')cmd('rock',g.x,g.y,erase);
  if(first){AudioManager.play('place');buzz(8)}
}
function pinchState(){const [a,b]=[...ptrs.values()],m=canvasXY((a.x+b.x)/2,(a.y+b.y)/2);return{d:Math.hypot(a.x-b.x,a.y-b.y)||1,m}}
function zoomAt(c,z,m,g){const b=paneOf(page.view);c.z=clamp(z,1,8);const kk=kfit*c.z;c.px=g.x-(m.x-cv.width/2)/kk;c.py=g.y-(m.y-(b.y0+b.h/2))/kk;clampCam(c,page.view);updateFit()}
function handleTap(e){
  const g=toGrid(e);let best=null,bd=2.4;
  const pool=page.view==='S'?[...sim.ants.filter(a=>a.L==='S'),...sim.rivals,...sim.beetles,...sim.spiders,...sim.pits]:[...sim.ants.filter(a=>a.L==='U'),...sim.worms,...(sim.repletes||[])];
  for(const a of pool){const rp=a.kind==='replete',dd=Math.hypot((rp?a.x+.5:a.x)-g.x,(rp?a.y+.5:a.y)-g.y),d=a.kind==='beetle'||a.kind==='worm'||a.kind==='spider'?Math.max(.6,dd-1.2):a.kind==='pit'?dd+.4:rp?dd+.2:dd;if(d<bd){bd=d;best=a}}   // ants win ties with the big beetle and a replete
  if(best&&best.kind==='replete')best=repleteInspObj(best);   // v1.7: a honeypot replete, inspected on the page
  if(!best&&page.view==='S'&&sim.rival&&Math.hypot(g.x-sim.rival.x-.5,g.y-sim.rival.y-.5)<2.5)best=rivalInspObj();   // v1.7: the rival nest's crater
  if(!best&&page.view==='S'){const pr=propHit(g.x,g.y);if(pr)best=propInspObj(pr)}   // v1.4: tap a log, stone or toadstool
  if(!best&&page.view==='U'){const u=ugHit(g.x,g.y);if(u)best=ugInspObj(u)}   // v1.5: tap a stone, clay, roots, a grub or a fossil
  if(!best&&page.view==='U'){const c=chamberAt(g.x,g.y);if(c>=0)best=chamberInspObj(c)}   // v1.7: tap a chamber to manage it
  if(best)openInsp(best);else if(insp)closeInsp();
}
/* the chamber under a point (underground), or near its label; -1 for none */
export function chamberAt(x,y){
  if(!sim.cham||!sim.CH)return -1;const cx=x|0,cy=y|0;
  if(cx>=0&&cy>=0&&cx<sim.W&&cy<sim.H){const c=sim.cham[cy*sim.W+cx];if(c>=0&&sim.CH[c]&&sim.CH[c].cells.length)return c}
  let best=-1,bd=2.5;sim.CH.forEach((h,c)=>{if(!h.cells.length||h.pending)return;const d=Math.hypot(x-h.cx-.5,y-h.cy-.5);if(d<bd){bd=d;best=c}});return best;
}
const endPtr=e=>{
  if(gest&&gest.mode==='pan'&&ptrs.size===1&&Math.hypot(e.clientX-gest.sx,e.clientY-gest.sy)<10&&performance.now()-gest.t<400)handleTap(e);
  if(painting&&page.tool==='block')cmd('blockEnd');
  ptrs.delete(e.pointerId);
  if(gest&&gest.mode==='pinch'&&ptrs.size<2){gest=null;if(ptrs.size===1){const p=[...ptrs.values()][0];gest={mode:'pan',x:p.x,y:p.y}}}
  if(!ptrs.size){painting=false;gest=null}
};
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
toolBtns.forEach(b=>b.addEventListener('click',()=>{
  const t=b.dataset.tool;
  if(page.tool===t&&t==='food'){foodType=foodType===2?(leafy()?4:1):2;syncFood();toast(foodType===1?'Dropping seeds':foodType===4?'Dropping leaves for the fungus garden':'Dropping berries (sugar, worth more)');return}
  if(page.tool===t&&t==='nudge'&&page.view==='S'){nudgeMode=(nudgeMode+1)%3;syncNudge();toast(['Nudge: alarm scent startles ants','Trail beacon: scouts and foragers head there for 45 s','Rally banner: soldiers guard that spot'][nudgeMode]);return}   // v1.7
  if(page.tool===t&&t==='temp'){tempMode=-tempMode;syncTemp();toast(tempMode>0?'Placing warm spots':'Placing cool spots');return}
  page.tool=page.tool===t?null:t;toolBtns.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.tool===page.tool)));
  // v1.3: the tool's hint is pinned above the dock while it is active (see syncToolHint)
}));
$('#tRain').addEventListener('click',()=>{cmd('rain');AudioManager.play('rain')});
trails.addEventListener('click',()=>setOverlay(!S.overlay));
cv.addEventListener('pointerdown',e=>{
  if(document.body.classList.contains('photo')){exitPhoto();e.preventDefault();return}
  page.camAnim=null;
  try{cv.setPointerCapture(e.pointerId)}catch(_){}
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===1)pickPane(e);   // v1.7 split view: the touched half becomes the active view
  if(ptrs.size===2){if(painting&&page.tool==='block')cmd('blockEnd');painting=false;setCam(page.view);/* a pinch ends a Block stroke: the bypass check still runs */const s=pinchState();gest={mode:'pinch',d0:s.d,z0:cams[page.view].z,g:{x:(s.m.x-ox)/k,y:(s.m.y-oy)/k}};return}
  if(ptrs.size>2)return;
  if(page.tool){const g=toGrid(e);painting=true;lastG=g;if(page.tool==='block')cmd('blockStart');erase=page.tool==='rock'&&page.view==='S'&&sim.rock[(g.y|0)*sim.W+(g.x|0)]===1;applyTool(g,true)}
  else gest={mode:'pan',x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,t:performance.now()};
});
cv.addEventListener('pointermove',e=>{
  if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(gest&&gest.mode==='pinch'&&ptrs.size>=2){const s=pinchState();zoomAt(cams[page.view],gest.z0*s.d/gest.d0,s.m,gest.g);return}
  if(painting){const g=toGrid(e),dx=g.x-lastG.x,dy=g.y-lastG.y,n=Math.ceil(Math.hypot(dx,dy));for(let s=1;s<=n;s++)applyTool({x:lastG.x+dx*s/n,y:lastG.y+dy*s/n},false);lastG=g;return}
  if(gest&&gest.mode==='pan'){const c=cams[page.view],sx=cv.width/cv.getBoundingClientRect().width,kk=kfit*c.z;c.px-=(e.clientX-gest.x)*sx/kk;c.py-=(e.clientY-gest.y)*sx/kk;gest.x=e.clientX;gest.y=e.clientY;clampCam(c,page.view)}
});
cv.addEventListener('pointerup',endPtr);
cv.addEventListener('pointercancel',endPtr);
cv.addEventListener('wheel',e=>{e.preventDefault();pickPane(e);setCam(page.view);const m=canvasXY(e.clientX,e.clientY),c=cams[page.view];zoomAt(c,c.z*Math.exp(-e.deltaY*.0015),m,{x:(m.x-ox)/k,y:(m.y-oy)/k})},{passive:false});
new ResizeObserver(size).observe(stage);
}
