/* v1.5: drawing the buried things in the underground view (world/underground.js): after the soil layer and before the
   water, brood, food and ants, so they sit in the soil behind everything that moves.
   - Revealed things are sprites (the pack's `buried_stone`, `boulder`, `fossil`, `root_mass`, `grub`, `clay`, or the
     placeholder shapes below), culled to the camera. Cells under a sprite that have been dug open are cut out of it, so a
     tunnel through clay or roots shows as a tunnel; those cut copies are cached per item and open-cell mask.
   - Hidden things show only as a faint tint in the soil itself (paint.js asks ugTint), baked into the persistent terrain
     layer, so they cost nothing per frame: greyer soil over stones, bluer over clay, darker over roots. Grubs and fossils
     give no hint at all: those are the finds.
   Works the same in both modes: sim.ug is the sim's list (local) or the page's mirror of it (worker: bridge.js). */
import {G} from '../config.js';
import {k,ox,oy,P,Q,viewBounds} from './camera.js';
import {blitFrame,frameH,frameW,SpriteManager,SW_CANVAS} from './sprites.js';
import {sim} from '../sim/state.js';
import {cv} from '../ui/dom.js';
import {TAU} from '../util/math.js';
import {eachFoot,GONE,RV,UG,UKEYS} from '../world/underground.js';

/* ---- hints in the soil (page side; per cell: kind index + 1 of a hidden item) ---- */
let hint=null;
/* [colour, strength, dither]: dithered hints tint only some cells (a speckle, like grit in the soil), never a solid block */
const HINT={buried_stone:[[124,122,118],.2,1],boulder:[[116,114,110],.2,1],clay:[[118,134,156],.1,0],root_mass:[[40,24,12],.18,1]};
const HK=UKEYS.map(k=>HINT[k]||null);
export function ugHintsAll(){
  if(!hint||hint.length!==sim.N)hint=new Uint8Array(sim.N);else hint.fill(0);
  for(const it of sim.ug||[])ugHintItem(it);
}
export function ugHintItem(it){
  if(!hint)return;const on=!(it.st&RV)&&!(it.st&GONE),v=UKEYS.indexOf(it.k)+1;
  eachFoot(it,j=>{if(on)hint[j]=v;else if(hint[j]===v)hint[j]=0});
}
/* paint.js: tints a soil cell's colour in place (c: [r,g,b] at index o of the colour buffer) */
export function ugTint(i,buf,o){
  if(!hint)return;const h=hint[i];if(!h)return;const H=HK[h-1];if(!H)return;
  const [c,t,dz]=H;if(dz){const x=i%sim.W,y=(i/sim.W)|0;if(((x*7+y*13)^(x*y))&2)return}
  buf[o]+=(c[0]-buf[o])*t;buf[o+1]+=(c[1]-buf[o+1])*t;buf[o+2]+=(c[2]-buf[o+2])*t;
}
/* cells to repaint after item `it` changed (footprint plus a ring, for the soil's occlusion) */
export function ugCells(it,cb){const U=UG[it.k];for(let y=it.y-1;y<=it.y+U.h;y++)for(let x=it.x-1;x<=it.x+U.w;x++)if(x>=0&&y>=G&&x<sim.W&&y<sim.H)cb(y*sim.W+x,x,y)}

/* ---- placeholder art: 6 px per cell (like a res-2 pack), drawn once per kind and frame ---- */
const PX=6,ph=new Map();
function ell(c,x,y,rx,ry,col,rot=0){c.fillStyle=col;c.beginPath();c.ellipse(x,y,Math.max(.5,rx),Math.max(.5,ry),rot,0,TAU);c.fill()}
function placeholder(key,f){
  const id=key+f;let cv0=ph.get(id);if(cv0)return cv0;
  const U=UG[key],w=U.w*PX,h=U.h*PX;cv0=document.createElement('canvas');cv0.width=w;cv0.height=h;const c=cv0.getContext('2d',SW_CANVAS);
  const j=(n)=>((f*7+n*13)%5)/5-.4;   // small per-frame variety
  switch(key){
    case 'buried_stone':
      ell(c,w/2+1,h/2+1.5,w*.44,h*.38,'#3a3430',j(1));ell(c,w/2,h/2,w*.44+j(2),h*.38,'#8c8780',j(1));
      ell(c,w/2-2,h/2-2.5,w*.24,h*.15,'#b4afa6',j(3));ell(c,w/2+3,h/2+3,w*.16,h*.08,'#6c6760');break;
    case 'boulder':
      ell(c,w/2+1.5,h/2+2,w*.47,h*.43,'#2e2a26');ell(c,w/2,h/2,w*.47,h*.43,'#7e7972');
      ell(c,w*.38,h*.36,w*.26,h*.17,'#a29d94');ell(c,w*.66,h*.62,w*.2,h*.14,'#68635c');
      c.strokeStyle='#4a4540';c.lineWidth=1.2;c.beginPath();c.moveTo(w*.55,h*.15);c.lineTo(w*.5,h*.45);c.lineTo(w*.62,h*.7);c.stroke();break;
    case 'fossil':{
      ell(c,w/2,h/2,w*.46,h*.42,'#5a4a3a');
      if(f%3===1){c.strokeStyle='#ece2cc';c.lineWidth=2;c.lineCap='round';c.beginPath();c.moveTo(w*.2,h*.7);c.lineTo(w*.78,h*.3);c.moveTo(w*.3,h*.3);c.lineTo(w*.45,h*.55);c.moveTo(w*.55,h*.62);c.lineTo(w*.72,h*.78);c.stroke();ell(c,w*.2,h*.7,2,2,'#ece2cc');ell(c,w*.78,h*.3,2,2,'#ece2cc')}
      else if(f%3===2){ell(c,w/2,h/2,w*.32,h*.18,'#c8b88e',-.6);c.strokeStyle='#8a7650';c.lineWidth=1;c.beginPath();c.moveTo(w*.25,h*.72);c.lineTo(w*.76,h*.28);for(let t=1;t<4;t++){const x=w*(.3+t*.11),y=h*(.68-t*.1);c.moveTo(x,y);c.lineTo(x-2,y-4);c.moveTo(x,y);c.lineTo(x+3,y+2)}c.stroke()}
      else{ell(c,w/2,h/2,w*.36,h*.36,'#e4d6b4');c.strokeStyle='#9c845c';c.lineWidth=1.3;c.beginPath();for(let t=0;t<3.2*TAU;t+=.25){const r=w*.34*(1-t/(3.4*TAU)),x=w/2+Math.cos(t)*r,y=h/2+Math.sin(t)*r;t?c.lineTo(x,y):c.moveTo(x,y)}c.stroke()}
      break}
    case 'root_mass':{
      c.lineCap='round';
      for(let p=0;p<3;p++){c.strokeStyle=['#2e1c0e','#7a5030','#b88a58'][p];c.lineWidth=[5.5,3.6,1.3][p];c.beginPath();
        for(let s=0;s<5;s++){const a=s*1.3+f,x0=w*(.15+.7*((s*37+f*11)%10)/10),y0=h*.05;c.moveTo(x0,y0);c.bezierCurveTo(x0+Math.cos(a)*w*.3,h*.35,x0-Math.sin(a)*w*.3,h*.65,w*(.2+.6*((s*53+f*7)%10)/10),h*.95)}
        c.stroke()}
      break}
    case 'grub':{
      c.lineCap='round';c.strokeStyle='#5c4630';c.lineWidth=PX*1.05;c.beginPath();c.arc(w/2,h/2,w*.3,.5,TAU-.9);c.stroke();
      c.strokeStyle='#efe4c6';c.lineWidth=PX*.8;c.beginPath();c.arc(w/2,h/2,w*.3,.5,TAU-.9);c.stroke();
      c.strokeStyle='#cdbb94';c.lineWidth=1;for(let s=0;s<4;s++){const a=.9+s*1.05;c.beginPath();c.moveTo(w/2+Math.cos(a)*w*.18,h/2+Math.sin(a)*h*.18);c.lineTo(w/2+Math.cos(a)*w*.42,h/2+Math.sin(a)*h*.42);c.stroke()}
      ell(c,w/2+Math.cos(TAU-.9)*w*.3,h/2+Math.sin(TAU-.9)*h*.3,2.4,2.4,'#b4702c');break}
    case 'clay':
      c.fillStyle='#7e8c9a';c.fillRect(0,1,w,h-2);c.fillRect(1,0,w-2,h);
      c.fillStyle='#98a6b2';c.fillRect(2,3+(f&1)*3,w-5,2);c.fillRect(4,h-6+(f&1),w-8,1);
      c.fillStyle='#67737f';c.fillRect(1,h-3,w-2,2);break;
  }
  /* crisp pixels: no half-transparent antialiasing round the shapes */
  const im=c.getImageData(0,0,w,h),d=im.data;for(let p=3;p<d.length;p+=4)d[p]=d[p]>=110?255:0;c.putImageData(im,0,0);
  ph.set(id,cv0);return cv0;
}

/* ---- the source image of an item: the pack's frame (an atlas cell or a canvas) or a placeholder, mirrored as generated ---- */
const vcache=new Map();let vSpr=null;
function source(it){
  if(vSpr!==SpriteManager.spr){vcache.clear();mcache.clear();vSpr=SpriteManager.spr}
  const sp=SpriteManager.spr[it.k],fr=sp&&sp.frames&&sp.frames.length?sp.frames:null,f=fr?(it.f|0)%fr.length:(it.f|0)&3,key=`${it.k}${f}${it.m?1:0}${fr?'p':'h'}`;
  let c=vcache.get(key);if(c)return[c,key];
  const src=fr?fr[f]:placeholder(it.k,f);
  if(!it.m){vcache.set(key,src);return[src,key]}
  const sw=frameW(src),sh=frameH(src);c=document.createElement('canvas');c.width=sw;c.height=sh;const x=c.getContext('2d',SW_CANVAS);x.translate(sw,0);x.scale(-1,1);blitFrame(x,src,0,0);
  vcache.set(key,c);return[c,key];
}
/* the same, with the cells that are open (dug) cut out */
const mcache=new Map();
function masked(it,src,key,mask){
  const mk=`${it.id}|${key}|${mask}`;let c=mcache.get(mk);if(c)return c;
  if(mcache.size>600)mcache.clear();
  const U=UG[it.k],sw=frameW(src),sh=frameH(src),cw=sw/U.w,chh=sh/U.h;
  c=document.createElement('canvas');c.width=sw;c.height=sh;const x=c.getContext('2d',SW_CANVAS);blitFrame(x,src,0,0);
  for(let dy=0;dy<U.h;dy++)for(let dx=0;dx<U.w;dx++)if(mask&(1<<(dy*U.w+dx)))x.clearRect(Math.floor(dx*cw),Math.floor(dy*chh),Math.ceil(cw),Math.ceil(chh));
  mcache.set(mk,c);return c;
}
export function drawUG(c){
  const L=sim.ug;if(!L||!L.length||!sim.soil)return;
  const vb=viewBounds('U'),x0=-ox/k-7,y0=(vb.y0-oy)/k-5,x1=(cv.width-ox)/k+1,y1=(vb.y0+vb.h-oy)/k+1,W=sim.W,so=sim.soil;
  for(const it of L){
    if(!(it.st&RV)||(it.st&GONE)||it.x<x0||it.x>x1||it.y<y0||it.y>y1)continue;
    const U=UG[it.k];let mask=0;
    for(let dy=0;dy<U.h;dy++){const r=(it.y+dy)*W+it.x;for(let dx=0;dx<U.w;dx++)if(so[r+dx]===0)mask|=1<<(dy*U.w+dx)}
    if(mask===(1<<(U.w*U.h))-1)continue;
    const [src,key]=source(it),im=mask?masked(it,src,key,mask):src;
    const px=Math.round(P(it.x)),py=Math.round(Q(it.y));
    blitFrame(c,im,px,py,Math.round(P(it.x+U.w))-px,Math.round(Q(it.y+U.h))-py);
  }
}
/* the inspector's ring */
export const ugRing=it=>k*(Math.max(UG[it.k].w,UG[it.k].h)/2+.6);
