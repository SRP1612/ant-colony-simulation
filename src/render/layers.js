/* v1.4: persistent map layers. The terrain of each view lives in its own small canvas (one pixel per cell) and is only
   repainted where cells changed; the pheromone overlay (surface) and the water and heat tint (underground) are separate
   low-rate layers on top. Each frame just scales these canvases onto the screen, so the per-frame cost no longer grows
   with W*H. Changes arrive from `src` at up to 10 Hz: on the page itself with no worker, or from the worker's messages. */
import {G,S} from '../config.js';
import {paintCell,paintVersion,terr,uterr} from './paint.js';
import {SpriteManager} from './sprites.js';
import {sim} from '../sim/state.js';
import {clamp,mix} from '../util/math.js';
import {ugCells,ugHintItem,ugHintsAll} from './underground.js';
const RATE=100;   // ms between pulls of terrain changes and overlay grids (10 Hz)
function layer(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');return{c,x,img:x.createImageData(w,h),x0:w,y0:h,x1:-1,y1:-1}}
const touch=(L,x,y)=>{if(x<L.x0)L.x0=x;if(x>L.x1)L.x1=x;if(y<L.y0)L.y0=y;if(y>L.y1)L.y1=y};
function flush(L){if(L.x1<0)return;L.x.putImageData(L.img,0,0,L.x0,L.y0,L.x1-L.x0+1,L.y1-L.y0+1);L.x0=L.img.width;L.y0=L.img.height;L.x1=L.y1=-1}
function all(L){L.x0=0;L.y0=0;L.x1=L.img.width-1;L.y1=L.img.height-1}
export const lay={S:null,U:null,oS:null,oU:null,sky:null,W:0,H:0,N:0};
/* food and root cells as lists, kept from the terrain changes: no per-frame scan of every cell for sprites */
let foodAt=null,rootAt=null;export const foodList={a:new Int32Array(64),n:0},rootList={a:new Int32Array(64),n:0};
function lset(L,at,i,on){
  const p=at[i];
  if(on&&!p){if(L.n===L.a.length){const b=new Int32Array(L.a.length*2);b.set(L.a);L.a=b}L.a[L.n]=i;at[i]=++L.n}
  else if(!on&&p){const j=L.a[--L.n];L.a[p-1]=j;at[j]=p;at[i]=0}
}
/* the change source: set by main.js (src/bridge.js). terrain() -> null (everything) | Int32Array of cells;
   overlay(view) -> {d:Uint32Array|Uint8Array, list:null|Int32Array} or null when nothing new; temps() -> chamber °C */
export let src=null;export const setSource=s=>{src=s;lay.W=0};
let lastPull=-1e9,pend={S:true,U:true,oS:true,oU:true},moistNow=-1,tilesNow=null,ovNow=null,paintV=-1;
function realloc(){
  const W=sim.W,H=sim.H;lay.W=W;lay.H=H;lay.N=W*H;
  lay.S=layer(W,H);lay.U=layer(W,H);lay.oS=layer(W,H);lay.oU=layer(W,H);lay.sky=layer(W,G);
  foodAt=new Int32Array(lay.N);rootAt=new Int32Array(lay.N);foodList.n=0;rootList.n=0;
  for(const L of [lay.oS,lay.oU])L.img.data.fill(0);
}
/* ---- surface terrain: moss and litter colours, rock, the dirt mound ---- */
function cellS(i,d,T){
  let r=terr[i*3],g=terr[i*3+1],b=terr[i*3+2];
  if(sim.rock[i]===1){const v=(r+g+b)/3;r=T.rock[0]+v*.35;g=T.rock[1]+v*.33;b=T.rock[2]+v*.3}
  else if(sim.mound[i]>0){const m=Math.min(1,sim.mound[i]*.35);r=mix(r,T.mound[0],m);g=mix(g,T.mound[1],m);b=mix(b,T.mound[2],m)}
  const p=i*4;d[p]=r;d[p+1]=g;d[p+2]=b;d[p+3]=255;
}
/* ---- underground terrain: soil strata with ambient occlusion next to cavities, tunnels and chambers ---- */
function cellU(i,d,T,vm){
  const W=sim.W,y=(i/W)|0,p=i*4;if(y<G){d[p+3]=0;return}
  const s=sim.soil[i];let r,g,b;
  if(s){
    if(s>=1&&s<=4)paintCell(i);
    let v=vm;
    if(y>G&&i>W&&i<lay.N-W){const so=sim.soil;
      if(so[i-1]===0||so[i+1]===0||so[i-W]===0||so[i+W]===0)v*=.68;
      else if(so[i-W-1]===0||so[i-W+1]===0||so[i+W-1]===0||so[i+W+1]===0)v*=.84}
    r=uterr[i*3]*v;g=uterr[i*3+1]*v;b=uterr[i*3+2]*v;
  }else{const t=sim.cham[i]>=0?T.chamber:T.tunnel;r=t[0];g=t[1];b=t[2]}
  d[p]=r;d[p+1]=g;d[p+2]=b;d[p+3]=255;
}
function fullTerrain(){
  const T=SpriteManager.tiles,dS=lay.S.img.data,dU=lay.U.img.data,vm=1-S.moist/100*.25;
  for(let i=0;i<lay.N;i++){cellS(i,dS,T);cellU(i,dU,T,vm);lset(foodList,foodAt,i,sim.fAmt[i]>0);lset(rootList,rootAt,i,sim.roots[i]===1&&i>=G*sim.W)}
  all(lay.S);all(lay.U);moistNow=S.moist;tilesNow=T;paintV=paintVersion;
}
function dirtyTerrain(list){
  const T=SpriteManager.tiles,dS=lay.S.img.data,dU=lay.U.img.data,vm=1-S.moist/100*.25,W=sim.W,N=lay.N;
  for(let k=0;k<list.length;k++){
    const i=list[k],x=i%W,y=(i/W)|0;
    cellS(i,dS,T);touch(lay.S,x,y);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const j=i+dy*W+dx;if(j<0||j>=N||x+dx<0||x+dx>=W)continue;cellU(j,dU,T,vm);touch(lay.U,x+dx,y+dy)}   // occlusion reaches the neighbours
    lset(foodList,foodAt,i,sim.fAmt[i]>0);lset(rootList,rootAt,i,sim.roots[i]===1&&i>=G*W);
    if(ovU){ovCellU(i,ovU[i],lay.oU.img.data,T);touch(lay.oU,x,y)}   // a fresh tunnel cell can hold water or join a heated chamber
  }
}
/* ---- overlays ---- */
const OS=[[176,124,255],[70,160,255],[255,206,64],[255,64,48]];
function ovCellS(i,v,d){
  const p=i*4;if(!v){d[p+3]=0;return}
  let keep=1,r=0,g=0,b=0;
  for(let k=0;k<4;k++){const t=((v>>>(k*8))&255)/255;if(!t)continue;const C=OS[k];r=r*(1-t)+C[0]*t;g=g*(1-t)+C[1]*t;b=b*(1-t)+C[2]*t;keep*=1-t}
  const a=1-keep;d[p]=r/a;d[p+1]=g/a;d[p+2]=b/a;d[p+3]=a*255+.5;
}
let heatT=null,heatOn=false;
function ovCellU(i,w,d,T){
  const p=i*4;if((i/sim.W|0)<G||sim.soil[i]!==0){d[p+3]=0;return}
  let keep=1,r=0,g=0,b=0;const add=(C,t)=>{r=r*(1-t)+C[0]*t;g=g*(1-t)+C[1]*t;b=b*(1-t)+C[2]*t;keep*=1-t};
  const c=sim.cham[i];
  if(heatOn&&c>=0&&heatT&&heatT[c]!=null){const dT=heatT[c]-27,h=clamp(Math.abs(dT)/12,0,.55);if(h>0)add(dT>0?[255,110,50]:[70,130,255],h)}
  if(w)add(T.water,w/255*.85);
  if(i===sim.entI&&sim.col.plugged)add(T.plug,1);
  if(keep>=1){d[p+3]=0;return}
  const a=1-keep;d[p]=r/a;d[p+1]=g/a;d[p+2]=b/a;d[p+3]=a*255+.5;
}
let ovS=null,ovU=null,plugNow=null;
function pullOverlay(v){
  const o=src.overlay(v);if(!o)return;
  const N=lay.N,L=v==='S'?lay.oS:lay.oU,d=L.img.data,T=SpriteManager.tiles,W=sim.W;
  if(v==='S'){ovS=o.d;if(!o.list){for(let i=0;i<N;i++)ovCellS(i,ovS[i],d);all(L)}else for(const i of o.list){ovCellS(i,ovS[i],d);touch(L,i%W,(i/W)|0)}}
  else{ovU=o.d;if(!o.list){for(let i=0;i<N;i++)ovCellU(i,ovU[i],d,T);all(L)}else for(const i of o.list){ovCellU(i,ovU[i],d,T);touch(L,i%W,(i/W)|0)}}
}
/* heat tint: whole chambers, redrawn when a chamber's temperature has moved by a tenth of a degree */
function heatPass(){
  const on=!!S.overlay,t=src.temps(),pl=!!(sim.col&&sim.col.plugged);
  let ch=on!==heatOn||pl!==plugNow||!heatT||!t||heatT.length!==t.length;
  if(!ch)for(let j=0;j<t.length;j++)if(Math.abs(t[j]-heatT[j])>.1){ch=true;break}
  if(!ch)return;
  heatOn=on;heatT=t?t.slice():null;plugNow=pl;
  const d=lay.oU.img.data,T=SpriteManager.tiles,W=sim.W;
  for(const h of sim.CH)for(const i of h.cells){ovCellU(i,ovU?ovU[i]:0,d,T);touch(lay.oU,i%W,(i/W)|0)}
  ovCellU(sim.entI,ovU?ovU[sim.entI]:0,d,T);touch(lay.oU,sim.entI%W,(sim.entI/W)|0);
}
/* sky rows above the cross-section: light, rain, the mound's hump; cheap (G rows), redrawn when they change */
let skyKey='';
function sky(){
  const T=SpriteManager.tiles,dl=clamp((sim.col.light-.4)/.6,0,1),rn=sim.col.rain*.6,mh=Math.min(G-1.5,Math.sqrt(sim.col.mound)*.45);
  const key=`${dl.toFixed(3)}|${rn.toFixed(3)}|${mh.toFixed(2)}|${sim.W}`;if(key===skyKey&&tilesNow===T)return;skyKey=key;
  const d=lay.sky.img.data,W=sim.W;
  for(let y=0;y<G;y++)for(let x=0;x<W;x++){
    const p=(y*W+x)*4,t=y/G;let r=mix(mix(16,30,t),mix(140,190,t),dl),g=mix(mix(22,34,t),mix(186,214,t),dl),b=mix(mix(40,52,t),mix(222,232,t),dl);
    r=mix(r,118,rn);g=mix(g,126,rn);b=mix(b,138,rn);
    const dx=Math.abs(x-sim.ex),hh=mh*(1-(dx/(mh*2+1.5))**2);
    if(G-y<=hh&&dx>0){r=T.mound[0]*(.7+.3*dl);g=T.mound[1]*(.7+.3*dl);b=T.mound[2]*(.7+.3*dl)}
    else if(y===G-1&&dx>0){r=T.grass[0]*(.6+.4*dl);g=T.grass[1]*(.6+.4*dl);b=T.grass[2]*(.6+.4*dl)}
    d[p]=r;d[p+1]=g;d[p+2]=b;d[p+3]=255;
  }
  all(lay.sky);flush(lay.sky);
}
/* once per frame, before drawing view v: bring the layers up to date (terrain and overlays at most 10 times a second) */
export function syncLayers(v,now){
  if(!src||!sim.W)return;
  if(lay.W!==sim.W||lay.H!==sim.H||lay.N!==sim.N){realloc();src.reset();lastPull=-1e9;ovS=ovU=null;heatT=null;skyKey=''}
  const T=SpriteManager.tiles;
  if(now-lastPull>=RATE||pend[v]||tilesNow!==T||moistNow!==S.moist||paintV!==paintVersion||ovNow!==S.overlay){
    lastPull=now;pend[v]=false;
    const list=src.terrain();
    if(!list||tilesNow!==T||moistNow!==S.moist||paintV!==paintVersion){fullTerrain();if(ovU)pullOverlay('U')}else if(list.length)dirtyTerrain(list);
    {const ch=src.ug?src.ug():[];   // v1.5: buried things seen or gone since the last pull: their soil hint changes
      if(ch===null){ugHintsAll();fullTerrain()}else if(ch.length){const T2=SpriteManager.tiles,dU=lay.U.img.data,vm=1-S.moist/100*.25;
        for(const id of ch){const it=sim.ug[id];if(!it)continue;ugHintItem(it);ugCells(it,(i,x,y)=>{if(sim.soil[i]>=1&&sim.soil[i]<=4)paintCell(i);cellU(i,dU,T2,vm);touch(lay.U,x,y)})}}}
    if(v==='S'&&S.overlay)pullOverlay('S');
    if(v==='U'){pullOverlay('U');heatPass()}
    if(ovNow!==S.overlay){ovNow=S.overlay;pend.U=true}
  }
  flush(lay.S);flush(lay.U);flush(lay.oS);flush(lay.oU);
  if(v==='U')sky();
}
export const forceSync=()=>{pend.S=pend.U=true};
