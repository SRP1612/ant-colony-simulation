/* Per-view cameras (surface and underground): canvas size, zoom, pan, and world -> screen (P, Q).
   v1.7 split view (page.split): the surface fits the top half of the canvas and the underground the bottom half, with a
   thin divider between; each view's camera fits, clamps and centres inside its own pane, so P, Q and (p - ox) / k map
   screen to world the same way in both modes. With page.split off everything is exactly as before (one full-canvas pane). */
import {sim} from '../sim/state.js';
import {cv,stage} from '../ui/dom.js';
import {clamp} from '../util/math.js';
import {page} from '../view.js';
/* ===================== camera (per view) ===================== */
export let dpr=1,k=1,ox=0,oy=0,kfit=1;
export const cams={S:{z:1,px:0,py:0},U:{z:1,px:0,py:0}};
/* half the divider strip's height in canvas pixels (the strip is 2 * divH tall: 4 css px) */
export const divH=()=>Math.round(2*dpr);
/* the canvas rows view v draws into: {y0, h} */
export function viewBounds(v){
  if(!page.split)return{y0:0,h:cv.height};
  const m=Math.floor(cv.height/2),d=divH();
  return v==='S'?{y0:0,h:Math.max(1,m-d)}:{y0:m+d,h:Math.max(1,cv.height-m-d)};
}
/* which view is under a pointer at clientY (the top half is the surface in split view) */
export function viewAt(clientY){
  if(!page.split)return page.view;
  const r=cv.getBoundingClientRect();return(clientY-r.top)/(r.height||1)<.5?'S':'U';
}
const fit=h=>{let kk=Math.min(cv.width/sim.W,h/sim.H);if(kk>=4)kk=Math.floor(kk);return kk};
/* the fit scale of view v's pane; both panes share one scale (they differ by a pixel at most), kept in kfit */
export function kfitFor(v){return page.split?Math.min(fit(viewBounds('S').h),fit(viewBounds('U').h)):fit(cv.height)}
let splitNow=false;
export function size(){const r=stage.getBoundingClientRect();dpr=Math.min(3,window.devicePixelRatio||1);cv.width=Math.max(1,Math.round(r.width*dpr));cv.height=Math.max(1,Math.round(r.height*dpr));layout()}
export function layout(){if(!sim.W)return;splitNow=!!page.split;kfit=kfitFor('S');clampCam(cams.S,'S');clampCam(cams.U,'U');updateFit()}
/* render.js: re-fit when the split switch has changed since the last layout */
export function checkSplit(){if(!!page.split!==splitNow)layout()}
export function clampCam(c,v){
  v=v||(c===cams.S?'S':'U');
  const b=viewBounds(v);c.z=clamp(c.z,1,8);const kk=kfit*c.z,hw=cv.width/(2*kk),hh=b.h/(2*kk);
  c.px=sim.W<=2*hw?sim.W/2:clamp(c.px,hw,sim.W-hw);c.py=sim.H<=2*hh?sim.H/2:clamp(c.py,hh,sim.H-hh);
}
export function setCam(v){const c=cams[v],b=viewBounds(v);k=kfit*c.z;ox=Math.round(cv.width/2-c.px*k);oy=Math.round(b.y0+b.h/2-c.py*k)}
export function resetCam(v){cams[v].z=1;cams[v].px=sim.W/2;cams[v].py=sim.H/2;clampCam(cams[v],v)}
export function updateFit(){const b=document.getElementById('fitBtn');if(b)b.hidden=!(cams[page.view].z>1.02)}
export const P=(x)=>ox+x*k,Q=(y)=>oy+y*k;
