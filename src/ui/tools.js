/* The tool dock and touch input: tools, pan and pinch-zoom, taps that open the inspector. */
import {AudioManager} from '../audio.js';
import {S,saveS} from '../config.js';
import {cams,clampCam,k,kfit,ox,oy,setCam,size,updateFit} from '../render/camera.js';
import {blockCell,handCarve} from '../sim/dig.js';
import {burstAlarm} from '../sim/fields.js';
import {fillPitAt} from '../sim/predators.js';
import {logEvent,sim} from '../sim/state.js';
import {$,cv,stage} from './dom.js';
import {buzz,exitPhoto,toast} from './hud.js';
import {closeInsp,insp,openInsp,propInspObj} from './inspector.js';
import {clamp,dcos,dsin,TAU} from '../util/math.js';
import {rnd} from '../util/rng.js';
import {propHit} from '../world/props.js';
import {page} from '../view.js';
export let foodType=1;
export let tempMode=1;
export const toolBtns=[...document.querySelectorAll('[data-tool]')];
const foodIcon=$('#foodIcon'),SEED_SVG=foodIcon.innerHTML,BERRY_SVG='<rect x="3" y="0" width="1" height="2" fill="#5f8f3a"/><rect x="4" y="1" width="2" height="1" fill="#7fb24a"/><rect x="2" y="2" width="4" height="5" fill="#c72c2c"/><rect x="1" y="3" width="6" height="3" fill="#c72c2c"/><rect x="2" y="3" width="1" height="1" fill="#ff8a80"/>';
function syncTemp(){const col2=tempMode>0?'#ff9a3c':'#5aa8ff',hi=tempMode>0?'#ffd9a8':'#cfe6ff';$('#tempIcon').innerHTML=`<rect x="3" y="0" width="2" height="6" fill="${col2}"/><rect x="2" y="5" width="4" height="3" fill="${col2}"/><rect x="3" y="1" width="1" height="3" fill="${hi}"/>`;$('#tempLbl').textContent=tempMode>0?'Warm':'Cool'}
export function syncDock(){
  const U=page.view==='U';
  document.querySelectorAll('.sTool').forEach(b=>b.hidden=U);document.querySelectorAll('.uTool').forEach(b=>b.hidden=!U);
  if(page.tool&&document.querySelector(`[data-tool="${page.tool}"]`).hidden){page.tool=null;toolBtns.forEach(x=>x.setAttribute('aria-pressed','false'))}
  $('#rainLbl').textContent=U?'Rain':'Rainburst';$('#trailsLbl').textContent=U?'Heat':'Trails';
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
  if(page.tool==='nudge'){
    const now=performance.now();if(!first&&now-nudgeT<250)return;nudgeT=now;
    if(page.view==='S'){burstAlarm(g.x,g.y,3,3);for(const r of sim.rivals)if(Math.hypot(r.x-g.x,r.y-g.y)<6)r.panic=1.5}
    for(const a of sim.ants){if(a.L!==page.view||a.role==='queen')continue;if(Math.hypot(a.x-g.x,a.y-g.y)<6&&a.role!=='soldier')a.panic=1.5}
    AudioManager.play('alarm');buzz(12);return;
  }
  if(page.view==='U'){
    if(page.tool==='carve'){handCarve(x,y,first);return}
    if(page.tool==='block'){for(let yy=y-1;yy<=y+1;yy++)for(let xx=x-1;xx<=x+1;xx++)blockCell(xx,yy);if(first){AudioManager.play('cavein');buzz(18)}return}
    if(page.tool==='temp'){const l=sim.spots[sim.spots.length-1];if(first||!l||Math.hypot(l.x-g.x,l.y-g.y)>3){sim.spots.push({x:g.x,y:g.y,k:tempMode,t:60});if(sim.spots.length>8)sim.spots.shift();sim.dirty=true;AudioManager.play('heat')}return}
    if(first)toast('Flip to the surface to use this tool');return;
  }
  if(page.tool==='carve'||page.tool==='block'||page.tool==='temp')return;
  if(page.tool==='food'){
    for(let s=0,n=foodType===2?1:2;s<n;s++){
      const a=rnd()*TAU,d=rnd()*1.4,xx=Math.round(g.x-.5+dcos(a)*d),yy=Math.round(g.y-.5+dsin(a)*d);
      if(xx<1||yy<1||xx>=sim.W-1||yy>=sim.H-1)continue;const j=yy*sim.W+xx;if(sim.rock[j]||Math.hypot(xx-sim.ex,yy-sim.ey)<2)continue;
      if(foodType===2){sim.fAmt[j]=Math.min(14,sim.fAmt[j]+8);sim.fQ[j]=2}else{sim.fAmt[j]=Math.min(8,sim.fAmt[j]+2);if(sim.fQ[j]!==2)sim.fQ[j]=1}
    }
  }else if(page.tool==='rock'){
    if(!erase&&fillPitAt(g.x,g.y))return;   // v1.3: dropping soil on an antlion pit fills it in
    for(let yy=y-1;yy<=y+1;yy++)for(let xx=x-1;xx<=x+1;xx++){
      if(xx<1||yy<1||xx>=sim.W-1||yy>=sim.H-1)continue;const j=yy*sim.W+xx;
      if(sim.rock[j]===2)continue;   // v1.4: a log or stone's footprint belongs to the prop, not the Rock tool
      if(erase)sim.rock[j]=0;else if(Math.hypot(xx-sim.ex,yy-sim.ey)>3&&Math.hypot(xx-sim.rival.x,yy-sim.rival.y)>3){sim.rock[j]=1;sim.fAmt[j]=0;sim.fQ[j]=0;sim.home[j]=sim.food[j]=sim.alarm[j]=0}
    }
  }
  if(first){AudioManager.play('place');buzz(8)}
}
function pinchState(){const [a,b]=[...ptrs.values()],m=canvasXY((a.x+b.x)/2,(a.y+b.y)/2);return{d:Math.hypot(a.x-b.x,a.y-b.y)||1,m}}
function zoomAt(c,z,m,g){c.z=clamp(z,1,8);const kk=kfit*c.z;c.px=g.x-(m.x-cv.width/2)/kk;c.py=g.y-(m.y-cv.height/2)/kk;clampCam(c);updateFit()}
function handleTap(e){
  const g=toGrid(e);let best=null,bd=2.4;
  const pool=page.view==='S'?[...sim.ants.filter(a=>a.L==='S'),...sim.rivals,...sim.beetles,...sim.spiders,...sim.pits]:[...sim.ants.filter(a=>a.L==='U'),...sim.worms];
  for(const a of pool){const dd=Math.hypot(a.x-g.x,a.y-g.y),d=a.kind==='beetle'||a.kind==='worm'||a.kind==='spider'?Math.max(.6,dd-1.2):a.kind==='pit'?dd+.4:dd;if(d<bd){bd=d;best=a}}   // ants win ties with the big beetle
  if(!best&&page.view==='S'){const pr=propHit(g.x,g.y);if(pr)best=propInspObj(pr)}   // v1.4: tap a log, stone or toadstool
  if(best)openInsp(best);else if(insp)closeInsp();
}
const endPtr=e=>{
  if(gest&&gest.mode==='pan'&&ptrs.size===1&&Math.hypot(e.clientX-gest.sx,e.clientY-gest.sy)<10&&performance.now()-gest.t<400)handleTap(e);
  if(painting&&page.tool==='block')sim.col.checkBypass=true;
  ptrs.delete(e.pointerId);
  if(gest&&gest.mode==='pinch'&&ptrs.size<2){gest=null;if(ptrs.size===1){const p=[...ptrs.values()][0];gest={mode:'pan',x:p.x,y:p.y}}}
  if(!ptrs.size){painting=false;gest=null}
};
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
toolBtns.forEach(b=>b.addEventListener('click',()=>{
  const t=b.dataset.tool;
  if(page.tool===t&&t==='food'){foodType=foodType===1?2:1;$('#foodLbl').textContent=foodType===1?'Seeds':'Berries';foodIcon.innerHTML=foodType===1?SEED_SVG:BERRY_SVG;toast(foodType===1?'Dropping seeds':'Dropping berries (sugar, worth more)');return}
  if(page.tool===t&&t==='temp'){tempMode=-tempMode;syncTemp();toast(tempMode>0?'Placing warm spots':'Placing cool spots');return}
  page.tool=page.tool===t?null:t;toolBtns.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.tool===page.tool)));
  // v1.3: the tool's hint is pinned above the dock while it is active (see syncToolHint)
}));
$('#tRain').addEventListener('click',()=>{logEvent('Rainburst');sim.col.burst=20;sim.col.rain=Math.max(sim.col.rain,.6);for(let i=0;i<sim.N;i++){sim.home[i]*=.2;sim.food[i]*=.2;sim.rHome[i]*=.2;sim.rFood[i]*=.2}let w=0;for(let k2=sim.aphids.length-1;k2>=0;k2--)if(rnd()<.5){sim.aphids[k2].dead=true;sim.aphids.splice(k2,1);w++}AudioManager.play('rain');toast(`Rainburst: trails wash out${w?`, ${w} aphids swept away`:''}, entrance at risk of flooding`)});
trails.addEventListener('click',()=>setOverlay(!S.overlay));
cv.addEventListener('pointerdown',e=>{
  if(document.body.classList.contains('photo')){exitPhoto();e.preventDefault();return}
  page.camAnim=null;
  try{cv.setPointerCapture(e.pointerId)}catch(_){}
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===2){painting=false;setCam(page.view);const s=pinchState();gest={mode:'pinch',d0:s.d,z0:cams[page.view].z,g:{x:(s.m.x-ox)/k,y:(s.m.y-oy)/k}};return}
  if(ptrs.size>2)return;
  if(page.tool){const g=toGrid(e);painting=true;lastG=g;sim.lastCarve=null;if(page.tool==='block')sim.col.blocked=new Set();erase=page.tool==='rock'&&page.view==='S'&&sim.rock[(g.y|0)*sim.W+(g.x|0)]===1;applyTool(g,true)}
  else gest={mode:'pan',x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,t:performance.now()};
});
cv.addEventListener('pointermove',e=>{
  if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(gest&&gest.mode==='pinch'&&ptrs.size>=2){const s=pinchState();zoomAt(cams[page.view],gest.z0*s.d/gest.d0,s.m,gest.g);return}
  if(painting){const g=toGrid(e),dx=g.x-lastG.x,dy=g.y-lastG.y,n=Math.ceil(Math.hypot(dx,dy));for(let s=1;s<=n;s++)applyTool({x:lastG.x+dx*s/n,y:lastG.y+dy*s/n},false);lastG=g;return}
  if(gest&&gest.mode==='pan'){const c=cams[page.view],sx=cv.width/cv.getBoundingClientRect().width,kk=kfit*c.z;c.px-=(e.clientX-gest.x)*sx/kk;c.py-=(e.clientY-gest.y)*sx/kk;gest.x=e.clientX;gest.y=e.clientY;clampCam(c)}
});
cv.addEventListener('pointerup',endPtr);
cv.addEventListener('pointercancel',endPtr);
cv.addEventListener('wheel',e=>{e.preventDefault();setCam(page.view);const m=canvasXY(e.clientX,e.clientY),c=cams[page.view];zoomAt(c,c.z*Math.exp(-e.deltaY*.0015),m,{x:(m.x-ox)/k,y:(m.y-oy)/k})},{passive:false});
new ResizeObserver(size).observe(stage);
}
