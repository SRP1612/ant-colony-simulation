/* Terrain props on the surface (v1.4 worldgen): logs, stones, pebbles, twigs, leaf litter, mushrooms, grass tufts.
   sim.props holds them as {k,x,y,f,r,m,id|d,t?}: key, centre in cells, art frame, quarter turns, mirror, then either
   the index in the generated base list (id) or d:1 for a prop added later by the seasons (t: remaining life).
   Logs and stones are obstacles: their footprint cells are sim.rock=2 (the Rock tool's rocks are 1), so every
   existing rock check (ant steps, pheromone diffusion, food, pits) treats them as solid. The rest is scenery.
   sim.shade (0-255 per cell) and sim.pcov (prop kind + 1 per covered cell) are rebuilt from the list, never saved.
   Whenever the list changes after init, sim.propsDirty is set so the page (or a worker's host) can pick it up. */
import {CORNERS} from '../config.js';
import {BIO,sim} from '../sim/state.js';
import {dcos,dsin,TAU} from '../util/math.js';
import {rnd} from '../util/rng.js';

/* ===================== the one tuning table ===================== */
/* w,h: sprite size in cells (res-1 art px / 3). block: obstacle footprint in cells (odd sizes, centred, cut = corners
   left open). shade: how much it cools an ant standing in or beside it in the heat (0-1), over shadeR extra cells.
   rot: 'hv' = horizontal or vertical, 'any' = any quarter turn, 'm' = mirror only (lighting or 3/4 view must stay up). */
export const PROPS={
  log:        {w:6,h:3,block:{fw:5,fh:3,cut:1},shade:.6,shadeR:1,rot:'hv',hit:2.6,
               name:'Fallen log',what:'A fallen branch going soft with moss and bark beetles',eff:'Ants walk round it; cool shade beside it'},
  stone:      {w:3,h:3,block:{fw:3,fh:3,cut:0},shade:.3,shadeR:1,rot:'m',hit:1.4,
               name:'Flat stone',what:'Too heavy to shift: warm on top, damp underneath',eff:'Ants walk round it; a little shade beside it'},
  pebbles:    {w:2,h:2,rot:'any',hit:.9,name:'Pebbles',what:'A few small smooth pebbles',eff:'Scenery: ants clamber over them'},
  twig:       {w:4,h:2,rot:'any',hit:1.4,name:'Twig',what:'A dry twig blown down from the canopy',eff:'Scenery: light enough to step over'},
  leaf_litter:{w:3,h:3,shade:.35,shadeR:0,rot:'any',hit:1.2,name:'Leaf litter',what:'Dry fallen leaves: not food, too tough to cut',eff:'Shade on hot days'},
  mushrooms:  {w:2,h:2,rot:'m',hit:.9,life:[90,170],name:'Toadstools',what:'They sprout after rain where the ground stays damp',eff:'A sign of damp ground'},
  grass_tuft: {w:2,h:2,shade:.15,shadeR:0,rot:'m',hit:.9,name:'Grass tuft',what:'A tuft of grass blades',eff:'A sliver of shade'}
};
export const PKEYS=Object.keys(PROPS);
/* no obstacle within these radii (cells) of the entrance or of any of the four rival nest sites; scenery keeps a smaller ring */
export const CLEAR={entB:9,entS:5,nestB:7,nestS:4,edgeB:3};
/* seasonal behaviour (sim seconds; checked every `step`, never per tick) */
export const SEASON={step:3,autumnLitter:1.3,mushCap:10,mushPerRain:[2,4],mushHeat:31,mushNear:4};

/* ---- geometry ---- */
const dims=p=>{const P=PROPS[p.k];return p.r&1?[P.h,P.w]:[P.w,P.h]};
export function eachFoot(p,cb){   // obstacle footprint cells
  const b=PROPS[p.k].block;if(!b)return;
  const fw=p.r&1?b.fh:b.fw,fh=p.r&1?b.fw:b.fh,hx=(fw-1)>>1,hy=(fh-1)>>1,cx=Math.floor(p.x),cy=Math.floor(p.y);
  for(let dy=-hy;dy<=hy;dy++)for(let dx=-hx;dx<=hx;dx++){
    if(b.cut&&Math.abs(dx)===hx&&Math.abs(dy)===hy)continue;
    const x=cx+dx,y=cy+dy;if(x>=1&&y>=1&&x<sim.W-1&&y<sim.H-1)cb(y*sim.W+x,x,y);
  }
}
export function eachCover(p,cb){   // cells under the drawn sprite's core
  const [w,h]=dims(p),x0=Math.floor(p.x-w/2+.3),x1=Math.floor(p.x+w/2-.3),y0=Math.floor(p.y-h/2+.3),y1=Math.floor(p.y+h/2-.3);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(x>=0&&y>=0&&x<sim.W&&y<sim.H)cb(y*sim.W+x,x,y);
}
export const stamp=p=>eachFoot(p,j=>{sim.rock[j]=2;sim.fAmt[j]=0;sim.fQ[j]=0});
export const unstamp=p=>eachFoot(p,j=>{if(sim.rock[j]===2)sim.rock[j]=0});

/* shade and cover grids, from the list */
export function rebuildProps(){
  if(!sim.shade||sim.shade.length!==sim.N){sim.shade=new Uint8Array(sim.N);sim.pcov=new Uint8Array(sim.N)}else{sim.shade.fill(0);sim.pcov.fill(0)}
  for(const p of sim.props){
    const P=PROPS[p.k],ki=PKEYS.indexOf(p.k)+1;
    eachCover(p,j=>{sim.pcov[j]=ki});
    if(P.shade){
      const v=Math.round(P.shade*255),[w,h]=dims(p),R=P.shadeR||0;
      for(let y=Math.floor(p.y-h/2-R+.3);y<=Math.floor(p.y+h/2+R-.3);y++)for(let x=Math.floor(p.x-w/2-R+.3);x<=Math.floor(p.x+w/2+R-.3);x++)
        if(x>=0&&y>=0&&x<sim.W&&y<sim.H){const j=y*sim.W+x;if(sim.shade[j]<v)sim.shade[j]=v}
    }
  }
}
/* how shaded an ant at (x,y) is, 0-1 */
export const shadeAt=(x,y)=>sim.shade?sim.shade[(y|0)*sim.W+(x|0)]/255:0;
/* the prop under a tap, for the inspector (biggest wins) */
export function propHit(x,y){
  let best=null,bd=1e9;
  for(const p of sim.props){const P=PROPS[p.k],d=Math.hypot(p.x-x,p.y-y)-P.hit;if(d<.35&&d<bd){bd=d;best=p}}
  return best;
}
/* keep a spot clear (a rival nest refounding there): obstacles and scenery within r cells go */
export function clearPropsNear(x,y,r){
  let n=0;
  for(let i=sim.props.length-1;i>=0;i--){const p=sim.props[i];if(Math.hypot(p.x-x,p.y-y)<r+Math.max(...dims(p))/2){removeProp(i);n++}}
  if(n)rebuildProps();
}
function removeProp(i){
  const p=sim.props[i];unstamp(p);p.gone=true;sim.props.splice(i,1);
  if(p.id!=null)(sim.propGone||(sim.propGone=[])).push(p.id);
  sim.propsDirty=true;
}
/* exclusion test shared by generation and the seasons */
export function clearOf(x,y,blocker){
  if(Math.hypot(x-sim.ex-.5,y-sim.ey-.5)<(blocker?CLEAR.entB:CLEAR.entS))return false;
  for(const c of CORNERS)if(Math.hypot(x-sim.W*c[0],y-sim.H*c[1])<(blocker?CLEAR.nestB:CLEAR.nestS))return false;
  return true;
}

/* ===================== reachability =====================
   Every open surface cell must be reachable from the entrance (4-connected, the strict reading of how ants step).
   Obstacles touching an unreachable pocket are removed until none is left; a pocket walled only by the player's
   rocks is filled in. Returns what it did, for the tests. */
export function validateReach(){
  const W=sim.W,H=sim.H,N=sim.N,seen=new Uint8Array(N),q=new Int32Array(N);let removed=0,filled=0;
  const open=j=>!sim.rock[j];
  for(let pass=0;pass<8;pass++){
    seen.fill(0);const s=sim.ey*W+sim.ex;let h=0,t=0;if(open(s)){seen[s]=1;q[t++]=s}
    while(h<t){const i=q[h++],x=i%W,y=(i/W)|0;
      if(x>1&&!seen[i-1]&&open(i-1)){seen[i-1]=1;q[t++]=i-1}if(x<W-2&&!seen[i+1]&&open(i+1)){seen[i+1]=1;q[t++]=i+1}
      if(y>1&&!seen[i-W]&&open(i-W)){seen[i-W]=1;q[t++]=i-W}if(y<H-2&&!seen[i+W]&&open(i+W)){seen[i+W]=1;q[t++]=i+W}}
    const lost=[];for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const j=y*W+x;if(!seen[j]&&open(j))lost.push(j)}
    if(!lost.length)break;
    const bad=new Uint8Array(N);for(const j of lost){bad[j]=1;bad[j-1]=1;bad[j+1]=1;bad[j-W]=1;bad[j+W]=1}
    let hit=0;
    for(let i=sim.props.length-1;i>=0;i--){const p=sim.props[i];if(!PROPS[p.k].block)continue;let t2=false;eachFoot(p,j=>{if(bad[j])t2=true});if(t2){removeProp(i);hit++}}
    removed+=hit;
    if(!hit||pass===7){for(const j of lost){sim.rock[j]=1;filled++}break}
  }
  rebuildProps();
  return{removed,filled};
}
/* true when every open interior cell, the entrance, the rival nest and all food are reachable (tests) */
export function reachReport(){
  const W=sim.W,H=sim.H,seen=new Uint8Array(sim.N),q=new Int32Array(sim.N),s=sim.ey*W+sim.ex;let h=0,t=0;
  if(!sim.rock[s]){seen[s]=1;q[t++]=s}
  while(h<t){const i=q[h++];for(const o of[1,-1,W,-W]){const j=i+o,x=j%W,y=(j/W)|0;if(x>=1&&y>=1&&x<W-1&&y<H-1&&!seen[j]&&!sim.rock[j]){seen[j]=1;q[t++]=j}}}
  let lost=0,food=0,foodLost=0;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const j=y*W+x;if(!sim.rock[j]&&!seen[j])lost++;if(sim.fAmt[j]>0){food++;if(!seen[j])foodLost++}}
  const rv=(sim.rival.y|0)*W+(sim.rival.x|0);
  return{entrance:!!seen[s],rival:!!seen[rv],lost,food,foodLost,props:sim.props.length,blockers:sim.props.filter(p=>PROPS[p.k].block).length};
}

/* ===================== seasons: cheap, occasional updates (every SEASON.step sim seconds) =====================
   Leaf litter thickens through autumn and thins in spring; toadstools pop up after rain near logs and in damp spots and
   fade over a couple of minutes (faster in the heat, at once in a frost); grass tufts dry out in autumn and in the desert
   summer and green up again in spring. Only worlds made by the generator (sim.col.wg) change, so older saves stay as they were. */
const q4=v=>Math.round(v*4)/4;
function addDyn(k,x,y,f,r,m,t){
  const p={k,x:q4(x),y:q4(y),f,r,m,d:1};if(t!=null){p.t=t;p.t0=t}
  if(!clearOf(p.x,p.y,false)||p.x<1.5||p.y<1.5||p.x>sim.W-1.5||p.y>sim.H-1.5)return false;
  let ok=true;eachCover(p,j=>{if(sim.rock[j]||sim.pcov[j])ok=false});if(!ok)return false;
  sim.props.push(p);eachCover(p,j=>{sim.pcov[j]=PKEYS.indexOf(k)+1});sim.propsDirty=true;return true;
}
export function propTick(dt){
  const S0=sim.col;if(!S0.wg)return;   // wgT: time to the next step, wgSeason: the season the tufts follow, wgRained: rain since the last sprouting
  if(S0.rain>.3)S0.wgRained=1;
  if((S0.wgT-=dt)>0)return;S0.wgT=SEASON.step;
  const sn=sim.col.season,bio=sim.col.biome,L=sim.props;let changed=false;
  /* grass tufts follow the seasons (the frame bias from Gemini's notes) */
  if(S0.wgSeason!==sn){S0.wgSeason=sn;
    for(const p of L)if(p.k==='grass_tuft'){const b=p.b??p.f;let f;
      if(bio==='desert')f=sn==='Summer'?3:sn==='Spring'&&b===2?2:b;
      else f=sn==='Autumn'||sn==='Winter'?(b<2?b+2:b):b;
      if(f!==p.f){p.f=f;changed=true}}
  }
  /* autumn litter: up to SEASON.autumnLitter x the generated amount more, dropped beside existing litter and logs */
  const litter=L.filter(p=>p.k==='leaf_litter'),base=litter.filter(p=>!p.d).length,dyn=litter.length-base;
  if(bio!=='desert'&&base){
    if(sn==='Autumn'&&dyn<base*SEASON.autumnLitter){
      const src=L.filter(p=>p.k==='leaf_litter'||p.k==='log'),n=1+((rnd()*2)|0);
      for(let s=0;s<n&&src.length;s++){const o=src[(rnd()*src.length)|0],a=rnd()*TAU,d=2+rnd()*3;if(addDyn('leaf_litter',o.x+dcos(a)*d,o.y+dsin(a)*d,(rnd()*4)|0,(rnd()*4)|0,rnd()<.5?1:0))changed=true}
    }else if((sn==='Spring'||sn==='Summer')&&dyn&&rnd()<.5){for(let i=L.length-1;i>=0;i--)if(L[i].k==='leaf_litter'&&L[i].d){L.splice(i,1);changed=true;break}}
  }
  /* toadstools: after a rain shower ends, a few clusters near logs and in damp spots; they fade */
  for(let i=L.length-1;i>=0;i--){const p=L[i];if(p.k!=='mushrooms'||p.t==null)continue;
    p.t-=SEASON.step*(sn==='Winter'?6:sim.col.temp>SEASON.mushHeat?2.5:1);if(p.t<=0){L.splice(i,1);changed=true}}
  if(S0.wgRained&&sim.col.rain<.05){S0.wgRained=0;
    const mo=BIO().moss,mushN=L.filter(p=>p.k==='mushrooms'&&p.d).length,cap=Math.round(SEASON.mushCap*sim.SC*sim.SC*(bio==='jungle'?1.6:1));
    if(bio!=='desert'&&sn!=='Winter'&&mushN<cap){
      const logs=L.filter(p=>p.k==='log'),[a0,a1]=SEASON.mushPerRain,n=Math.round((a0+rnd()*(a1-a0))*sim.SC*(bio==='jungle'?1.5:1));
      for(let c=0;c<n;c++){
        let x,y;
        if(logs.length&&rnd()<.6){const o=logs[(rnd()*logs.length)|0],a=rnd()*TAU,d=2.5+rnd()*1.5;x=o.x+dcos(a)*d*(o.r&1?.6:1.3);y=o.y+dsin(a)*d*(o.r&1?1.3:.6)}
        else{let tries=12;do{x=3+rnd()*(sim.W-6);y=3+rnd()*(sim.H-6)}while(--tries&&!(sim.tB[(y|0)*sim.W+(x|0)]<.36&&sim.tA[(y|0)*sim.W+(x|0)]>mo-.08));if(!tries)continue}
        const [l0,l1]=PROPS.mushrooms.life,m=1+((rnd()*2)|0);
        for(let s=0;s<m;s++){const a=rnd()*TAU;if(addDyn('mushrooms',x+dcos(a)*s*1.6,y+dsin(a)*s*1.6,(rnd()*4)|0,0,rnd()<.5?1:0,l0+rnd()*(l1-l0)))changed=true}
      }
    }
  }
  if(changed){rebuildProps();sim.propsDirty=true}
}

/* ===================== save =====================
   A generated world saves only what changed since generation: the base props that are gone, frames that changed,
   and the seasonal props. Loading regenerates the base list from the seed (worldgen.js) and applies the changes. */
const pk=p=>[PKEYS.indexOf(p.k),p.x,p.y,p.f,p.r,p.m];
export function propsSave(){
  if(!sim.col.wg){if(!sim.props||!sim.props.length)return undefined;return{v:0,all:sim.props.map(pk)}}
  const ch=[],dyn=[];for(const p of sim.props){if(p.d)dyn.push(p.t!=null?[...pk(p),p.t,p.t0]:pk(p));else if(p.f!==p.b)ch.push([p.id,p.f])}
  return{v:sim.col.wg,gone:sim.propGone||[],ch,dyn};
}
const unpk=a=>{const k=PKEYS[a[0]];if(!k||!Number.isFinite(a[1])||!Number.isFinite(a[2]))return null;const p={k,x:a[1],y:a[2],f:a[3]|0,r:a[4]|0,m:a[5]|0};return p};
/* base: the regenerated base list (or null for a legacy world) */
export function propsRestore(d,base){
  sim.props=[];sim.propGone=[];
  if(d&&d.all)for(const a of d.all){const p=unpk(a);if(p)sim.props.push(p)}
  else if(base){
    sim.propGone=d&&Array.isArray(d.gone)?d.gone.filter(Number.isInteger):[];const gone=new Set(sim.propGone),ch=new Map(d&&Array.isArray(d.ch)?d.ch:[]);
    for(const p of base)if(!gone.has(p.id)){if(ch.has(p.id))p.f=ch.get(p.id)|0;sim.props.push(p)}
    if(d&&Array.isArray(d.dyn))for(const a of d.dyn){const p=unpk(a);if(!p)continue;p.d=1;if(a.length>6){p.t=+a[6];p.t0=+a[7]}sim.props.push(p)}
  }
  rebuildProps();sim.propsDirty=true;
}
