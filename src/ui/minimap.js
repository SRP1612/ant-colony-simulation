/* v1.4 minimap: a small map in the bottom-right corner while zoomed in. It shows the whole map (the view's terrain
   layer, scaled down), the part on screen as a rectangle, the nest, the rival nest, food and creatures; tap or drag on
   it to move the camera there. Drawn at most 15 times a second, from the layers the main view already keeps. */
import {G} from '../config.js';
import {cams,clampCam,kfit,updateFit,viewBounds} from '../render/camera.js';
import {foodList,lay} from '../render/layers.js';
import {sim} from '../sim/state.js';
import {$,cv} from './dom.js';
import {page} from '../view.js';
const box=$('#mini'),mc=box.getContext('2d');
let lastT=0,mw=0,mh=0;
/* sizes the canvas to the map's shape: 76 css px wide (88 on wide screens), never taller than 150 */
function fit(){
  const d=Math.min(3,window.devicePixelRatio||1),w0=innerWidth>=600?88:76,h0=Math.min(150,Math.round(w0*sim.H/sim.W)),w1=Math.round(h0*sim.W/sim.H);
  box.style.width=w1+'px';box.style.height=h0+'px';mw=Math.round(w1*d);mh=Math.round(h0*d);
  if(box.width!==mw||box.height!==mh){box.width=mw;box.height=mh}
}
const dot=(x,y,r,col)=>{mc.fillStyle=col;mc.fillRect(Math.round(x*mw/sim.W-r),Math.round(y*mh/sim.H-r),Math.max(1,Math.round(r*2)),Math.max(1,Math.round(r*2)))};
/* the nests: a bright square in a dark frame, so they stand out from the food */
const mark=(x,y,r,col)=>{dot(x,y,r+1,'#1b120c');dot(x,y,r,col)};
export function drawMini(now){
  const v=page.view,on=!!sim.W&&!!lay.S&&cams[v].z>1.02&&!page.flip&&!document.body.classList.contains('photo');
  if(box.hidden===on)box.hidden=!on;
  if(!on||now-lastT<66)return;lastT=now;
  fit();const d=mw/76;
  mc.imageSmoothingEnabled=true;mc.fillStyle='#1b120c';mc.fillRect(0,0,mw,mh);
  if(v==='S')mc.drawImage(lay.S.c,0,0,mw,mh);else{mc.drawImage(lay.U.c,0,0,mw,mh);mc.drawImage(lay.sky.c,0,0,mw,G*mh/sim.H);if(lay.skyFg)mc.drawImage(lay.skyFg.c,0,0,mw,G*mh/sim.H)}
  const r=Math.max(1,Math.round(d));
  if(v==='S'){
    const fl=foodList,step=fl.n>600?Math.ceil(fl.n/600):1;mc.globalAlpha=.7;for(let k=0;k<fl.n;k+=step){const i=fl.a[k];dot(i%sim.W+.5,(i/sim.W|0)+.5,r*.5,'#e8c04a')}mc.globalAlpha=1;
    for(const p of sim.pits)dot(p.x,p.y,r,'#c9a56b');
    for(const b of sim.beetles)dot(b.x,b.y,r*1.5,'#4fd1c5');
    for(const o of sim.spiders)dot(o.x,o.y,r*1.5,'#ff5b4f');
    if(sim.rival&&!sim.rival.defeated)mark(sim.rival.x+.5,sim.rival.y+.5,r*2,'#b07cff');
    mark(sim.ex+.5,sim.ey+.5,r*2.5,'#9dff5c');
  }else{
    for(const w of sim.worms)dot(w.x,w.y,r*1.5,'#ff8fa3');
    const q=sim.col&&sim.col.queen;if(q&&q.cx!=null)mark(q.cx+.5,q.cy+.5,r*2,'#9dff5c');
    mark(sim.ex+.5,G,r*1.5,'#9dff5c');
  }
  /* the part on screen */
  const c=cams[v],kk=kfit*c.z,hw=cv.width/(2*kk),hh=viewBounds(v).h/(2*kk);
  const x0=(c.px-hw)*mw/sim.W,y0=(c.py-hh)*mh/sim.H,x1=(c.px+hw)*mw/sim.W,y1=(c.py+hh)*mh/sim.H;
  mc.lineWidth=Math.max(1,Math.round(1.5*d));mc.strokeStyle='#fff3c4';mc.strokeRect(Math.max(0,x0)+.5,Math.max(0,y0)+.5,Math.min(mw,x1)-Math.max(0,x0)-1,Math.min(mh,y1)-Math.max(0,y0)-1);
}
function jump(e){
  const b=box.getBoundingClientRect(),c=cams[page.view];
  c.px=(e.clientX-b.left)/b.width*sim.W;c.py=(e.clientY-b.top)/b.height*sim.H;clampCam(c,page.view);updateFit();page.camAnim=null;lastT=0;
}
export function setup(){
  let drag=false;
  box.addEventListener('pointerdown',e=>{e.stopPropagation();drag=true;try{box.setPointerCapture(e.pointerId)}catch(_){}jump(e)});
  box.addEventListener('pointermove',e=>{if(drag)jump(e)});
  const end=()=>{drag=false};box.addEventListener('pointerup',end);box.addEventListener('pointercancel',end);
}
