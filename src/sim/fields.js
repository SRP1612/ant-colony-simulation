/* Grid fields: BFS distance fields for underground navigation, pheromone diffusion and evaporation, water flow. */
import {ABS,G,S} from '../config.js';
import {chT} from './colony.js';
import {bypass} from './dig.js';
import {sim} from './state.js';
import {dexp,INF} from '../util/math.js';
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
  sim.fields.worm=null;if(sim.wormE){const sd=[],wx=sim.wormE.x|0,wy=sim.wormE.y|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const j=(wy+dy)*sim.W+wx+dx;if(j>G*sim.W&&j<sim.N&&sim.soil[j]===0)sd.push(j)}if(sd.length)sim.fields.worm=bfs(sd)}
  let air=0;for(let i=G*sim.W;i<sim.N;i++)if(sim.soil[i]===0)air++;sim.col.air=air;
  sim.dirty=false;sim.lastBuild=sim.simT;
  if(sim.col.checkBypass){sim.col.checkBypass=false;bypass()}
}
function diffuse(a,d,f){
  for(let y=1;y<sim.H-1;y++){let i=y*sim.W+1;for(let x=1;x<sim.W-1;x++,i++){if(sim.rock[i]){sim.tmp[i]=0;continue}const v=(a[i]*(1-d)+(a[i-1]+a[i+1]+a[i-sim.W]+a[i+sim.W])*d*.25)*f;sim.tmp[i]=v<1e-4?0:v}}
  for(let x=0;x<sim.W;x++){sim.tmp[x]=0;sim.tmp[sim.N-sim.W+x]=0}for(let y=0;y<sim.H;y++){sim.tmp[y*sim.W]=0;sim.tmp[y*sim.W+sim.W-1]=0}
  a.set(sim.tmp);
}
function evap(a,f){for(let i=0;i<sim.N;i++){const v=a[i];if(v)a[i]=v<1e-3?0:v*f}}
export function pher(dt){
  const e=.006+(S.decay/100)**2*.3,w=sim.col.rain*1.2;
  diffuse(sim.home,.06,dexp(-(e+w)*dt));
  diffuse(sim.food,.06,dexp(-(e*1.2+w)*dt));
  diffuse(sim.alarm,.3,dexp(-(1.1+w)*dt));
  evap(sim.rHome,dexp(-(e+w)*dt));evap(sim.rFood,dexp(-(e*1.2+w)*dt));evap(sim.rAlarm,dexp(-(1.4+w)*dt));
}
export function waterStep(dt){
  const m=1-S.moist/100*.7;let fl=0;
  for(let y=sim.H-2;y>=G;y--){
    const rev=y&1;
    for(let xx=1;xx<sim.W-1;xx++){
      const x=rev?xx:sim.W-1-xx,i=y*sim.W+x;let w=sim.water[i];
      if(w<.002||sim.soil[i]!==0){sim.water[i]=0;continue}
      const b=i+sim.W;
      if(sim.soil[b]===0&&sim.water[b]<1){const t=Math.min(w,1-sim.water[b]);sim.water[b]+=t;w-=t}
      else w-=dt*ABS[sim.soil[b]]*m*(sim.roots[b]?.4:1);
      if(w>.01)for(let s=-1;s<=1;s+=2){const j=i+s;if(sim.soil[j]===0&&sim.water[j]<w){const t=(w-sim.water[j])*.25;sim.water[j]+=t;w-=t}}
      sim.water[i]=w>0?w:0;if(w>.3)fl++;
    }
  }
  sim.col.flood=fl;
}
export function burstAlarm(x,y,r,amt){for(let yy=Math.floor(y-r);yy<=y+r;yy++)for(let xx=Math.floor(x-r);xx<=x+r;xx++){if(xx<1||yy<1||xx>=sim.W-1||yy>=sim.H-1)continue;const d=Math.hypot(xx-x,yy-y);if(d<=r)sim.alarm[yy*sim.W+xx]+=amt*(1-d/(r+1))}}
