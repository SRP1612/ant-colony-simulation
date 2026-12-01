/* v1.4 worldgen: drawing the terrain props on the surface view (one call, after the ground and puddles, before food,
   entrances and creatures, so the night, dusk and overcast passes that follow tint them like the ground).
   Each prop draws its own fixed frame (SpriteManager.draw would idle-cycle a frame-0 item, so it isn't used here),
   turned and mirrored as generation chose. Turned, mirrored and rain-darkened copies are built once and cached
   (v1.8: frames may be atlas cells, so they are read through blitFrame / frameW / frameH).
   Until the art pack is loaded, simple placeholder shapes stand in. */
import {k,ox,oy,P,Q,viewBounds} from './camera.js';
import {blitFrame,frameH,frameW,SpriteManager,SW_CANVAS} from './sprites.js';
import {sim} from '../sim/state.js';
import {cv} from '../ui/dom.js';
import {clamp,TAU} from '../util/math.js';
import {PROPS} from '../world/props.js';

const cache=new Map();let cacheSpr=null;
/* wet ground darkens per channel (render.js: r*=1-.28w, g*=1-.2w, b*=1-.06w); props follow in 4 steps */
const WETC=w=>`rgb(${Math.round(255*(1-.28*w))},${Math.round(255*(1-.2*w))},${Math.round(255*(1-.06*w))})`;
function variant(p,fr,wb){
  if(cacheSpr!==SpriteManager.spr){cache.clear();cacheSpr=SpriteManager.spr}
  const f=(p.f|0)%fr.length,rot=p.r&3;if(!wb&&!rot&&!p.m)return fr[f];   // v1.8: unturned and dry, straight from the atlas
  const key=`${p.k}${f}${rot}${p.m?1:0}${wb}`;let c=cache.get(key);if(c)return c;
  const src=wb?variant(p,fr,0):fr[f],sw=frameW(src),sh=frameH(src),w=!wb&&rot&1?sh:sw,h=!wb&&rot&1?sw:sh;
  c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',SW_CANVAS);x.imageSmoothingEnabled=false;
  if(wb){blitFrame(x,src,0,0);x.globalCompositeOperation='multiply';x.fillStyle=WETC(wb/4);x.fillRect(0,0,w,h);x.globalCompositeOperation='destination-in';blitFrame(x,src,0,0)}
  else{x.translate(w/2,h/2);x.rotate(rot*Math.PI/2);if(p.m)x.scale(-1,1);blitFrame(x,src,-sw/2,-sh/2)}
  cache.set(key,c);return c;
}
/* how visible a prop is: toadstools fade in after rain and out as they wither, and hide in winter */
function alphaOf(p){
  if(p.k!=='mushrooms')return 1;
  if(sim.col.season==='Winter')return 0;
  return p.t==null?1:clamp(Math.min((p.t0-p.t)/6+.2,p.t/24),0,1);
}
/* low-zoom static prop layer: on big maps at fit view (k < 5), hundreds of static props (everything except fading
   mushrooms) bake into one cached offscreen canvas so drawProps issues 1 drawImage instead of 400-600 per frame. */
let bakeCv=null,bakeKey='',bakeSrc=null;
function getStaticLayer(L,spr,wb){
  const W=sim.W,H=sim.H,S=W<=128?6:3,key=`${W}x${H}|${L.length}|${wb}|${sim.col&&sim.col.seed||0}`;
  if(bakeCv&&bakeSrc===L&&bakeKey===key&&cacheSpr===spr)return bakeCv;
  if(cacheSpr!==spr){cache.clear();cacheSpr=spr;bakeCv=null}
  const cw=W*S,ch=H*S;
  if(!bakeCv||bakeCv.width!==cw||bakeCv.height!==ch){bakeCv=document.createElement('canvas');bakeCv.width=cw;bakeCv.height=ch}
  const x=bakeCv.getContext('2d');x.imageSmoothingEnabled=false;x.clearRect(0,0,cw,ch);
  const px=S/(3*(SpriteManager.res||1)),wet=wb/4;
  for(const p of L){
    if(p.k==='mushrooms')continue;
    const sp=spr[p.k];
    if(sp&&sp.frames&&sp.frames.length){const im=variant(p,sp.frames,wb),dw=Math.max(1,Math.round(frameW(im)*px)),dh=Math.max(1,Math.round(frameH(im)*px));blitFrame(x,im,Math.round(p.x*S-dw/2),Math.round(p.y*S-dh/2),dw,dh)}
    else placeholder(x,p,p.x*S,p.y*S,S,1-.25*wet);
  }
  bakeKey=key;bakeSrc=L;return bakeCv;
}
export function drawProps(c){
  const L=sim.props;if(!L||!L.length)return;
  const spr=SpriteManager.spr,px=SpriteManager.px(k,1),wet=sim.col.wet||0,wb=wet>.05?clamp(Math.round(wet*4),1,4):0;
  const vb=viewBounds('S'),x0=-ox/k-4,y0=(vb.y0-oy)/k-4,x1=(cv.width-ox)/k+4,y1=(vb.y0+vb.h-oy)/k+4;   // only what is on screen
  const baked=k<5&&L.length>40;
  if(baked)c.drawImage(getStaticLayer(L,spr,wb),ox,oy,sim.W*k,sim.H*k);
  for(const p of L){
    if(baked&&p.k!=='mushrooms')continue;
    if(p.x<x0||p.x>x1||p.y<y0||p.y>y1)continue;
    const a=alphaOf(p);if(a<=0)continue;if(a<1)c.globalAlpha=a;
    const sp=spr[p.k];
    if(sp&&sp.frames&&sp.frames.length){const im=variant(p,sp.frames,wb),dw=Math.max(1,Math.round(frameW(im)*px)),dh=Math.max(1,Math.round(frameH(im)*px));blitFrame(c,im,Math.round(P(p.x)-dw/2),Math.round(Q(p.y)-dh/2),dw,dh)}
    else placeholder(c,p,P(p.x),Q(p.y),k,1-.25*wet);
    if(a<1)c.globalAlpha=1;
  }
}
export const propRing=p=>k*((PROPS[p.k]?PROPS[p.k].hit:1)+.45);

/* ---- placeholder shapes (before the pack loads, or a pack without props) ---- */
const rgb=(c,m)=>`rgb(${c[0]*m|0},${c[1]*m|0},${c[2]*m|0})`;
const SH='rgba(10,6,2,.32)';
function ell(c,x,y,rx,ry,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,Math.max(.5,rx),Math.max(.5,ry),0,0,TAU);c.fill()}
function placeholder(c,p,x,y,s,m){
  const v=p.r&1,ax=v?0:1,ay=v?1:0,o=Math.max(1,s*.12),h=(p.f*7+3)%5;   // h: small per-frame variety
  switch(p.k){
    case 'log':{
      const L=s*2.8,R=s*.72;c.lineCap='round';
      c.strokeStyle=SH;c.lineWidth=R*2;c.beginPath();c.moveTo(x-ax*L+o,y-ay*L+o);c.lineTo(x+ax*L+o,y+ay*L+o);c.stroke();
      c.strokeStyle=rgb(p.f===3?[118,104,92]:[96,66,42],m);c.beginPath();c.moveTo(x-ax*L,y-ay*L);c.lineTo(x+ax*L,y+ay*L);c.stroke();
      c.strokeStyle=rgb([132,96,62],m);c.lineWidth=Math.max(1,R*.45);c.beginPath();c.moveTo(x-ax*L*.8-ay*R*.35,y-ay*L*.8-ax*R*.35);c.lineTo(x+ax*L*.7-ay*R*.35,y+ay*L*.7-ax*R*.35);c.stroke();
      ell(c,x+ax*L,y+ay*L,R*.7,R*.7,rgb([196,164,118],m));
      if(p.f!==3){c.fillStyle=rgb([88,128,52],m);c.fillRect(Math.round(x-ax*s*.6),Math.round(y-ay*s*.6-R*.5),Math.max(1,s*.5|0),Math.max(1,s*.25|0))}
      c.lineCap='butt';break;
    }
    case 'stone':ell(c,x+o,y+o,s*1.2,s*1.05,SH);ell(c,x,y,s*1.2,s*1.05,rgb([128,126,120],m));ell(c,x-s*.3,y-s*.3,s*.55,s*.4,rgb([168,166,158],m));if(p.f===2)ell(c,x+s*.2,y-s*.1,s*.35,s*.25,rgb([92,124,60],m));break;
    case 'pebbles':for(let j=0;j<3+(h&1);j++){const a=j*2.1+h,d=s*.55;const px=x+Math.cos(a)*d,py=y+Math.sin(a)*d;ell(c,px+o*.6,py+o*.6,s*.22,s*.18,SH);ell(c,px,py,s*.22,s*.18,rgb(j&1?[150,140,124]:[122,122,118],m))}break;
    case 'twig':{const a=(p.r&3)*Math.PI/2+(p.m?.4:-.4),L=s*1.8;c.strokeStyle=rgb([128,96,62],m);c.lineWidth=Math.max(1,s*.16);c.beginPath();c.moveTo(x-Math.cos(a)*L,y-Math.sin(a)*L);c.lineTo(x+Math.cos(a)*L,y+Math.sin(a)*L);c.moveTo(x+Math.cos(a)*L*.2,y+Math.sin(a)*L*.2);c.lineTo(x+Math.cos(a+.7)*L*.8,y+Math.sin(a+.7)*L*.8);c.stroke();break}
    case 'leaf_litter':{const a=(p.r&3)*Math.PI/2+.6;c.save();c.translate(x,y);c.rotate(a);ell(c,o,o,s*.95,s*.45,SH);ell(c,0,0,s*.95,s*.45,rgb([150,84,48],m));ell(c,s*.5,s*.5,s*.6,s*.3,rgb([184,150,104],m));c.restore();break}
    case 'mushrooms':for(let j=0;j<2+(h&1);j++){const px=x+(j-1)*s*.5,py=y+(j&1?s*.3:-s*.1);c.fillStyle=rgb([238,226,200],m);c.fillRect(Math.round(px-s*.07),Math.round(py),Math.max(1,s*.14|0),Math.max(1,s*.3|0));ell(c,px,py,s*.3,s*.2,rgb(p.f===2?[176,84,56]:[196,150,96],m))}break;
    case 'grass_tuft':{c.strokeStyle=rgb(p.f>=2?[170,156,96]:[70,128,52],m);c.lineWidth=Math.max(1,s*.1);c.beginPath();for(let j=-2;j<=2;j++){const a=-Math.PI/2+j*.38;c.moveTo(x,y+s*.4);c.quadraticCurveTo(x+Math.cos(a)*s*.4,y+s*.4+Math.sin(a)*s*.5,x+Math.cos(a)*s*.85,y+s*.4+Math.sin(a)*s*.9)}c.stroke();break}
  }
}
