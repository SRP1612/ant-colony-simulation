/* Per-view cameras (surface and underground): canvas size, zoom, pan, and world -> screen (P, Q). */
import {sim} from '../sim/state.js';
import {cv,stage} from '../ui/dom.js';
import {clamp} from '../util/math.js';
import {page} from '../view.js';
/* ===================== camera (per view) ===================== */
export let dpr=1,k=1,ox=0,oy=0,kfit=1;
export const cams={S:{z:1,px:0,py:0},U:{z:1,px:0,py:0}};
export function size(){const r=stage.getBoundingClientRect();dpr=Math.min(3,window.devicePixelRatio||1);cv.width=Math.max(1,Math.round(r.width*dpr));cv.height=Math.max(1,Math.round(r.height*dpr));layout()}
export function layout(){if(!sim.W)return;let kk=Math.min(cv.width/sim.W,cv.height/sim.H);if(kk>=4)kk=Math.floor(kk);kfit=kk;clampCam(cams.S);clampCam(cams.U);updateFit()}
export function clampCam(c){c.z=clamp(c.z,1,8);const kk=kfit*c.z,hw=cv.width/(2*kk),hh=cv.height/(2*kk);c.px=sim.W<=2*hw?sim.W/2:clamp(c.px,hw,sim.W-hw);c.py=sim.H<=2*hh?sim.H/2:clamp(c.py,hh,sim.H-hh)}
export function setCam(v){const c=cams[v];k=kfit*c.z;ox=Math.round(cv.width/2-c.px*k);oy=Math.round(cv.height/2-c.py*k)}
export function resetCam(v){cams[v].z=1;cams[v].px=sim.W/2;cams[v].py=sim.H/2;clampCam(cams[v])}
export function updateFit(){const b=document.getElementById('fitBtn');if(b)b.hidden=!(cams[page.view].z>1.02)}
export const P=(x)=>ox+x*k,Q=(y)=>oy+y*k;
