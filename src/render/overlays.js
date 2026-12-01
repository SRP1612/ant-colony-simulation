/* v1.3 light and weather passes over the surface: puddles, pits and webs, night and dusk, rain. */
import {dpr,k,ox,oy,P,Q,viewBounds} from './camera.js';
import {SpriteManager} from './sprites.js';
import {sim} from '../sim/state.js';
import {cv} from '../ui/dom.js';
import {clamp,mix,TAU} from '../util/math.js';
/* ===================== v1.3 content: light and weather passes (surface view) =====================
   A few full-view fills per frame and no per-cell work. Night is a cool multiply, stronger on the ground than on the
   creatures (which also get a faint moonlit rim), so ants stay readable. Dawn and dusk are warm. Rain greys the light,
   darkens low ground into puddles, and slants streaks and splashes across the view. Desert noon gets glare and shimmer. */
let puddleCv=null,puddleSrc=null;
const WHITE3=[255,255,255],rgbMix=(a,b,t)=>`rgb(${mix(a[0],b[0],t)|0},${mix(a[1],b[1],t)|0},${mix(a[2],b[2],t)|0})`;
function lightNow(){const L=sim.col.light;return{n:clamp((.72-L)/.32,0,1),w:L<.985?clamp(1-Math.abs(L-.76)/.2,0,1):0,dawn:Math.cos(TAU*sim.simT/240+.3)>0}}
export function viewRect(){const b=viewBounds('S'),x0=Math.max(ox,0),y0=Math.max(oy,b.y0),x1=Math.min(ox+sim.W*k,cv.width),y1=Math.min(oy+sim.H*k,b.y0+b.h);   // v1.7: the surface's own pane in split view
  return[x0,y0,Math.max(0,x1-x0),Math.max(0,y1-y0)]}
/* low ground (from the litter noise) holds water: built once per map, drawn smoothed as soft puddles while the ground is wet */
function puddleMap(){
  if(puddleCv&&puddleSrc===sim.tB&&puddleCv.width===sim.W&&puddleCv.height===sim.H)return puddleCv;
  puddleCv=document.createElement('canvas');puddleCv.width=sim.W;puddleCv.height=sim.H;puddleSrc=sim.tB;
  const x=puddleCv.getContext('2d'),im=x.createImageData(sim.W,sim.H),d=im.data;
  for(let i=0;i<sim.N;i++){const v=sim.tB[i];if(v<.3&&!sim.rock[i]){d[i*4]=30;d[i*4+1]=44;d[i*4+2]=68;d[i*4+3]=Math.min(1,(.3-v)/.14)*200}}
  x.putImageData(im,0,0);return puddleCv;
}
export function groundPass(c,vis){   // vis: render.js's on-screen test (pits and webs are under 2 cells across, inside its margin)
  if(sim.col.wet>.15){c.save();c.imageSmoothingEnabled=true;c.globalAlpha=Math.min(.75,(sim.col.wet-.15)*1.2);c.drawImage(puddleMap(),ox,oy,sim.W*k,sim.H*k);c.restore()}
  for(const p of sim.pits)if(!vis||vis(p.x,p.y))SpriteManager.pit(c,p,P(p.x),Q(p.y),k);
  for(const w of sim.webs)if(!vis||vis(w.x,w.y))SpriteManager.web(c,w,P(w.x),Q(w.y),k);
}
export function skyPass(c,stage){
  const {n,w,dawn}=lightNow(),pre=stage==='pre';
  if(pre)SpriteManager.nightRim=n*.35;
  const [x0,y0,ww,hh]=viewRect();if(!ww||!hh)return;
  c.save();c.globalCompositeOperation='multiply';
  if(n>0){c.fillStyle=rgbMix(WHITE3,pre?[132,146,196]:[178,188,226],n);c.fillRect(x0,y0,ww,hh)}
  if(w>0){c.fillStyle=rgbMix(WHITE3,dawn?[255,224,204]:[255,192,152],w*(pre?1:.6));c.fillRect(x0,y0,ww,hh)}
  if(pre&&sim.col.rain>.05){c.fillStyle=rgbMix(WHITE3,[178,186,200],Math.min(1,sim.col.rain));c.fillRect(x0,y0,ww,hh)}
  c.restore();
  if(pre)return;
  if(w>0){c.fillStyle=`rgba(255,${dawn?170:132},${dawn?112:72},${(.12*w).toFixed(3)})`;c.fillRect(x0,y0,ww,hh)}
  if(sim.col.biome==='desert'&&sim.col.light>.97&&sim.col.temp>33&&sim.col.rain<.1){   // noon glare and a slow heat shimmer
    const h=Math.min(1,(sim.col.temp-33)/9);
    c.save();c.globalCompositeOperation='screen';c.fillStyle=`rgba(255,236,196,${(.1*h).toFixed(3)})`;c.fillRect(x0,y0,ww,hh);c.restore();
    const bh=Math.max(1,Math.round(k*.35)),n2=22;
    for(let j=0;j<n2;j++){const yy=y0+((j/n2+sim.simT*.035+Math.sin(j*1.7)*.02)%1)*hh,a=.03*h*(1+Math.sin(sim.simT*2.5+j*2.1));if(a>.002){c.fillStyle=`rgba(255,248,226,${a.toFixed(3)})`;c.fillRect(x0,Math.round(yy),ww,bh)}}
  }
}
export function rainPass(c){
  const r=sim.col.rain;if(r<.03)return;const [x0,y0,ww,hh]=viewRect();if(!ww||!hh)return;
  const n=Math.round(r*170),l=clamp(k*1.8,10*dpr,30*dpr),sl=.3;
  c.strokeStyle=`rgba(196,214,238,${(.28+.25*r).toFixed(2)})`;c.lineWidth=Math.max(1,Math.round(dpr*.75));c.beginPath();
  for(let j=0;j<n;j++){const x=x0+Math.random()*(ww+l*sl),y=y0-l+Math.random()*(hh+l);c.moveTo(x,y);c.lineTo(x-l*sl,y+l)}   // cosmetic: Math.random, not the sim's rnd
  c.stroke();
  c.strokeStyle=`rgba(214,228,246,${(.35*r).toFixed(2)})`;c.beginPath();   // splashes where drops land
  for(let j=0,m=Math.round(r*34);j<m;j++){const x=x0+Math.random()*ww,y=y0+Math.random()*hh,rr=clamp(k*(.2+Math.random()*.3),1.5*dpr,6*dpr);c.moveTo(x+rr,y);c.ellipse(x,y,rr,rr*.5,0,0,TAU)}
  c.stroke();
}
/* ===================== v1.7: the Keeper's beacon and nocturnal fireflies (surface) ===================== */
/* a soft ring pulsing out over the ground round the beacon, then its flag */
export function beaconPass(c,vis){
  const b=sim.beacon;if(!b||!vis(b.x,b.y))return;
  const x=P(b.x),y=Q(b.y),fade=clamp((b.t??1)/2,0,1),rally=b.kind==='rally',col=rally?'255,90,68':'255,206,64',lw=Math.max(1,Math.round(1.4*dpr));
  c.lineWidth=lw;
  for(let j=0;j<2;j++){const ph=(sim.simT*.7+j*.5)%1,R=k*(.6+ph*(rally?3.2:2.6));
    c.strokeStyle=`rgba(${col},${((1-ph)*.55*fade).toFixed(3)})`;c.beginPath();c.ellipse(x,y,R,R*.62,0,0,TAU);c.stroke()}
  c.fillStyle=`rgba(${col},${(.16*fade).toFixed(3)})`;c.beginPath();c.ellipse(x,y,k*.9,k*.56,0,0,TAU);c.fill();
  if(fade<1)c.globalAlpha=fade;SpriteManager.flag(c,b,P(b.x),Q(b.y-.35),k);c.globalAlpha=1;
}
/* fireflies over forest and jungle floors on mild dry nights: positions come from a hash of the world and the firefly's
   index plus slow drifting sines of sim time, so nothing is stored or allocated */
const hsh=(i,s)=>(((Math.imul(i+1,2654435761)^Math.imul(s+7,40503)^Math.imul(sim.W*31+sim.H,97))>>>0)%10007)/10007;
export function fireflyPass(c,vis){
  const col=sim.col,bi=col.biome;if(bi!=='forest'&&bi!=='jungle')return;
  if(!(col.light<.68&&col.rain<.35&&col.season!=='Winter'))return;
  const on=clamp((.68-col.light)/.12,0,1)*(1-col.rain/.35);if(on<.02)return;
  const n=Math.round(clamp(14+sim.W*sim.H/3000,14,28)),t=sim.simT;
  for(let i=0;i<n;i++){
    const x=hsh(i,1)*sim.W+Math.sin(t*.13+i*1.3)*3.2+Math.sin(t*.37+i)*.8,y=hsh(i,2)*sim.H+Math.cos(t*.11+i*2.1)*2.6+Math.sin(t*1.7+i*.9)*.35;
    if(!vis(x,y))continue;
    const p=Math.sin(t*(1.6+hsh(i,3))+i*2.39),ph=on*(p>0?p*p:0);
    SpriteManager.firefly(c,P(x),Q(y),k,ph);
  }
}
