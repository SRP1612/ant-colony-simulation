/* Grid fields: BFS distance fields for underground navigation, pheromone diffusion and evaporation, water flow. */
import {ABS,G,S} from '../config.js';
import {chT} from './colony.js';
import {bypass} from './dig.js';
import {popB,sim} from './state.js';
import {dexp,INF} from '../util/math.js';
import {ugAbs} from '../world/underground.js';
/* ===================== underground navigation ===================== */
/* reuses the previous field's buffer and one shared queue: rebuilding fields used to allocate ~200 KB per pass on big maps */
let bfsQ=null;
function bfs(seeds,out){
  const d=out&&out.length===sim.N?out.fill(INF):new Int32Array(sim.N).fill(INF);if(!bfsQ||bfsQ.length!==sim.N)bfsQ=new Int32Array(sim.N);const q=bfsQ;let h=0,t=0;
  for(const s of seeds)if(d[s]){d[s]=0;q[t++]=s}
  while(h<t){const i=q[h++],nd=d[i]+1;for(let k=0;k<4;k++){const j=i+sim.NB4[k];if(sim.soil[j]===0&&d[j]>nd){d[j]=nd;q[t++]=j}}}
  return d;
}
const roleCells=r=>{const a=[];for(const ch of sim.CH)if(ch.role===r)for(const i of ch.cells)a.push(i);return a};
export const capOf=r=>{let n=0;for(const ch of sim.CH)if(ch.role===r)n+=ch.cells.length;return n};
/* how much refuse the middens hold: 2 per cell (v1.4: times popB^2 on big maps, whose colonies die by the thousand) */
export const midCap=()=>capOf('midden')*2*popB()**2;
export const nurseries=()=>{const r=[];sim.CH.forEach((h,i)=>{if(h.role==='nursery'&&h.cells.length>=4)r.push(i)});return r};
export const needsMove=b=>{
  if(b.carried||b.ch===sim.col.pref)return false;
  const c=b.ch;if(c<0||!sim.CH[c]||sim.CH[c].role!=='nursery')return true;
  if(sim.col.prefFull)return false;
  return Math.abs(chT(c)-27)>Math.abs(chT(sim.col.pref)-27)+1.5;
};
export function chooseNursery(){
  if(!sim.col.prefFull)return sim.col.pref;
  const alt=nurseries().filter(i=>i!==sim.col.pref).sort((p,q)=>Math.abs(chT(p)-27)-Math.abs(chT(q)-27))[0];
  return alt===undefined?sim.col.pref:alt;
}
export function buildFields(){
  const F=sim.fields;F.ent=bfs([sim.entI],F.ent);
  // core chambers always get a field, even when caved in completely: an empty field just means "no route", where null used to crash ants idling there
  for(let c=0;c<sim.CH.length;c++)if(c<5||sim.CH[c].role==='nursery')F[c]=bfs(sim.CH[c].cells,F[c]);
  F.gran=bfs(roleCells('granary'),F.gran);F.mid=bfs(roleCells('midden'),F.mid);
  sim.fields.dig=sim.digT>=0?bfs([sim.digT]):null;
  const cs=sim.corpses.map(c=>c.y*sim.W+c.x);sim.fields.corpse=cs.length?bfs(cs):null;
  const it=sim.brood.filter(needsMove).map(b=>b.y*sim.W+b.x);sim.fields.item=it.length?bfs(it):null;
  sim.fields.uf=sim.uFood.length?bfs(sim.uFood.map(u=>u.y*sim.W+u.x)):null;
  sim.fields.sprout=sim.sprouts&&sim.sprouts.length?bfs(sim.sprouts.map(p=>p.y*sim.W+p.x)):null;   // v1.7: sprouts to pull out of a wet granary
  sim.fields.worm=null;if(sim.wormE){const sd=[],wx=sim.wormE.x|0,wy=sim.wormE.y|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const j=(wy+dy)*sim.W+wx+dx;if(j>G*sim.W&&j<sim.N&&sim.soil[j]===0)sd.push(j)}if(sd.length)sim.fields.worm=bfs(sd)}
  let air=0;for(let i=G*sim.W;i<sim.N;i++)if(sim.soil[i]===0)air++;sim.col.air=air;
  sim.dirty=false;sim.lastBuild=sim.simT;
  if(sim.col.checkBypass){sim.col.checkBypass=false;bypass()}
}
/* v1.4: scent is only worked on where there is any. The grid is cut into 16x16 blocks. A block is worked on when it held
   scent after the last pass or was written since (scented(): ants, rivals, fights, alarms mark the block of every cell
   they add scent to), and so are its 8 neighbours, because scent spreads one cell per pass. Every cell left out holds 0
   and would come out of the full pass as exactly 0, so the result is bit-identical to diffusing the whole grid. */
const BS=16,BSH=4;
let bw=0,bh=0,pw=null,dil=null,blist=null,refs=null;const act={};
export function scented(i){if(pw)pw[((((i/sim.W)|0)>>BSH)*bw)+((i%sim.W)>>BSH)]=1}
function pherInit(){
  bw=Math.ceil(sim.W/BS);bh=Math.ceil(sim.H/BS);const nb=bw*bh;pw=new Uint8Array(nb);dil=new Uint8Array(nb);blist=new Int32Array(nb);
  refs={};for(const k of ['home','food','alarm','rHome','rFood','rAlarm']){refs[k]=sim[k];act[k]=new Uint8Array(nb).fill(1)}   // a new colony or a load: everything once
}
/* the blocks to work on for one grid: active or written, plus their neighbours; returns how many (in blist) */
function blocks(has,has2){
  dil.fill(0);
  for(let by=0;by<bh;by++)for(let bx=0;bx<bw;bx++){const b=by*bw+bx;if(!has[b]&&!pw[b]&&!(has2&&has2[b]))continue;
    for(let y=Math.max(0,by-1);y<=Math.min(bh-1,by+1);y++)for(let x=Math.max(0,bx-1);x<=Math.min(bw-1,bx+1);x++)dil[y*bw+x]=1}
  let n=0;for(let b=0;b<bw*bh;b++)if(dil[b])blist[n++]=b;return n;
}
let tmp2=null;
/* diffuses one grid, or two with the same rate in one sweep (home and food): cells are computed exactly as one at a time */
function diffuse(a,f,b,fb,d,hasA,hasB){
  const W=sim.W,H=sim.H,tmp=sim.tmp,rock=sim.rock,two=!!b,dd=1-d;
  if(two&&(!tmp2||tmp2.length!==sim.N))tmp2=new Float32Array(sim.N);
  const t2=tmp2,n=blocks(hasA,hasB);
  for(let q=0;q<n;q++){
    const k=blist[q],x0=(k%bw)*BS,y0=((k/bw)|0)*BS,x1=Math.min(W,x0+BS),y1=Math.min(H,y0+BS),xa=Math.max(x0,1),xb=Math.min(x1,W-1);let nzA=0,nzB=0;
    for(let y=y0;y<y1;y++){const r=y*W;
      if(y===0||y===H-1){for(let i=r+x0;i<r+x1;i++){tmp[i]=0;if(two)t2[i]=0}continue}
      if(x0===0){tmp[r]=0;if(two)t2[r]=0}
      if(x1===W){tmp[r+W-1]=0;if(two)t2[r+W-1]=0}
      for(let i=r+xa,e=r+xb;i<e;i++){
        if(rock[i]){tmp[i]=0;if(two)t2[i]=0;continue}
        const v=(a[i]*dd+(a[i-1]+a[i+1]+a[i-W]+a[i+W])*d*.25)*f;if(v<1e-4)tmp[i]=0;else{tmp[i]=v;nzA=1}
        if(two){const u=(b[i]*dd+(b[i-1]+b[i+1]+b[i-W]+b[i+W])*d*.25)*fb;if(u<1e-4)t2[i]=0;else{t2[i]=u;nzB=1}}
      }}
    hasA[k]=nzA;if(two)hasB[k]=nzB;
  }
  for(let q=0;q<n;q++){const k=blist[q],x0=(k%bw)*BS,y0=((k/bw)|0)*BS,x1=Math.min(W,x0+BS),y1=Math.min(H,y0+BS);
    for(let y=y0;y<y1;y++){const i=y*W;a.set(tmp.subarray(i+x0,i+x1),i+x0);if(two)b.set(t2.subarray(i+x0,i+x1),i+x0)}}
}
function evap(a,f,has){
  const W=sim.W,H=sim.H,n=blocks(has);
  for(let q=0;q<n;q++){
    const b=blist[q],x0=(b%bw)*BS,y0=((b/bw)|0)*BS,x1=Math.min(W,x0+BS),y1=Math.min(H,y0+BS);let nz=0;
    for(let y=y0;y<y1;y++)for(let i=y*W+x0,e=y*W+x1;i<e;i++){const v=a[i];if(v){if(v<1e-3)a[i]=0;else{a[i]=v*f;nz=1}}}
    has[b]=nz;
  }
}
export function pher(dt){
  if(!refs||bw!==Math.ceil(sim.W/BS)||bh!==Math.ceil(sim.H/BS)||refs.home!==sim.home||refs.food!==sim.food||refs.alarm!==sim.alarm||refs.rHome!==sim.rHome||refs.rFood!==sim.rFood||refs.rAlarm!==sim.rAlarm)pherInit();
  const e=.006+(S.decay/100)**2*.3,w=sim.col.rain*1.2;
  diffuse(sim.home,dexp(-(e+w)*dt),sim.food,dexp(-(e*1.2+w)*dt),.06,act.home,act.food);
  diffuse(sim.alarm,dexp(-(1.1+w)*dt),null,0,.3,act.alarm,null);
  evap(sim.rHome,dexp(-(e+w)*dt),act.rHome);evap(sim.rFood,dexp(-(e*1.2+w)*dt),act.rFood);evap(sim.rAlarm,dexp(-(1.4+w)*dt),act.rAlarm);
  pw.fill(0);
}
/* pheromone blocks that may hold scent right now (for the overlay, track.js): worked on last pass, or written since.
   Fills out (one byte per block, bw*bh) and returns {bw,bh,BS}, or null when the state doesn't describe the current
   grids (a new colony or a load before the next pass): then the caller must look at every cell. */
export function pherActive(out){
  if(!refs||bw!==Math.ceil(sim.W/BS)||bh!==Math.ceil(sim.H/BS)||refs.home!==sim.home||refs.food!==sim.food||refs.alarm!==sim.alarm||refs.rFood!==sim.rFood)return null;
  const nb=bw*bh,h=act.home,f=act.food,a=act.alarm,r=act.rFood;
  for(let b=0;b<nb;b++)out[b]=h[b]|f[b]|a[b]|r[b]|pw[b];
  return{bw,bh,BS};
}
/* v1.7.1: water is only worked on where there is any. Each row is cut into segments of 16 cells, walked in the same
   order as the cells were; when the walk reaches a segment whose cells all hold +0 (all bits 0, read 32 bits at a time
   through an integer view), it is passed over: each of its cells would have been a no-op (0 < .002, set to 0 again).
   The test is made right then, so water that came in from a neighbour earlier in the same pass is seen exactly as the
   full walk saw it, and nothing has to tell this code where water was put (rain at the entrance, tests, a load). */
let wbits=null;
const bitsOf=w=>wbits&&wbits.buffer===w.buffer&&wbits.byteOffset===w.byteOffset&&wbits.length===w.length?wbits:(wbits=new Int32Array(w.buffer,w.byteOffset,w.length));
/* the water's bit view (for the overlay, track.js): a cell is 0 exactly when its 32 bits are */
export const waterBits=()=>bitsOf(sim.water);
export function waterStep(dt){
  const m=1-S.moist/100*.7,W=sim.W,water=sim.water,soil=sim.soil,roots=sim.roots,u=bitsOf(water),sbw=Math.ceil(W/BS);let fl=0;
  for(let y=sim.H-2;y>=G;y--){
    const rev=y&1,r=y*W;
    for(let q=0;q<sbw;q++){
      const sx=rev?q:sbw-1-q,xa=Math.max(1,sx*BS),xb=Math.min(W-2,sx*BS+BS-1);
      let any=0;for(let i=r+xa;i<=r+xb;i++)any|=u[i];if(!any)continue;   // all +0: nothing in it moves
      for(let x=rev?xa:xb;rev?x<=xb:x>=xa;rev?x++:x--){
        const i=r+x;let w=water[i];
        if(w<.002||soil[i]!==0){water[i]=0;continue}
        const b=i+W;
        if(soil[b]===0&&water[b]<1){const t=Math.min(w,1-water[b]);water[b]+=t;w-=t}
        else w-=dt*ABS[soil[b]]*m*(roots[b]?.4:1)*ugAbs(b);   // v1.5: clay holds water (puddles pool above), damp soil takes less
        if(w>.01)for(let s=-1;s<=1;s+=2){const j=i+s;if(soil[j]===0&&water[j]<w){const t=(w-water[j])*.25;water[j]+=t;w-=t}}
        water[i]=w>0?w:0;if(w>.3)fl++;
      }
    }
  }
  sim.col.flood=fl;
}
export function burstAlarm(x,y,r,amt){for(let yy=Math.floor(y-r);yy<=y+r;yy++)for(let xx=Math.floor(x-r);xx<=x+r;xx++){if(xx<1||yy<1||xx>=sim.W-1||yy>=sim.H-1)continue;const d=Math.hypot(xx-x,yy-y);if(d<=r){sim.alarm[yy*sim.W+xx]+=amt*(1-d/(r+1));scented(yy*sim.W+xx)}}}
