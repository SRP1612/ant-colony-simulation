/* Underground world (v1.5): soil strata, moisture and hard bands, and the things buried in the soil — buried stones,
   boulders, clay lenses, root masses, grubs and fossils — so digging is exploring.
   Like the surface (worldgen.js), everything comes from the colony seed on its own random stream (noise.js), seeded by
   mixSeed(colony seed, UV, W, H, biome), never from the sim's rnd(). A save regenerates it and stores only what changed.

   Items: sim.ug = [{k,x,y,f,m,id,st}], x,y = top-left cell, w x h cells from UG[k]; st bits RV (seen), FD (reached:
   a fossil found, a grub eaten), GONE (left out at generation, or eaten). sim.ugAt (item index + 1 per footprint cell)
   and sim.uAbs (water absorption per cell) are rebuilt from the list; sim.uH (dig hardness x32) and sim.uM (moisture
   0-255) are static grids from the seed. None of these four are saved.
   Changes after generation go to sim.ugCh (item ids) and set sim.ugDirty, so the page (or the worker's host) can redraw.
   If UV changes, bump it: a save of another version is treated as an older world and upgraded (ugRestore). */
import {G} from '../config.js';
import {hooks} from '../sim/hooks.js';
import {logEvent,sim} from '../sim/state.js';
import {clamp,dcos,dsin,TAU} from '../util/math.js';
import {fbm,hash2,mixSeed,mkRng,vnoise} from './noise.js';
import {surfaceRoots} from './worldgen.js';

export const UV=1;   // underground generator version: saved as col.ugv
export const RV=1,FD=2,GONE=4;

/* ===================== the one tuning table ===================== */
/* w,h: sprite size in cells (res-1 art px / 3); cut: footprint corners left out. block: undiggable, tunnels route round.
   hard: dig time multiplier. abs: share of water the cell soaks up (clay holds it, so puddles pool above). hold: root
   masses keep ceilings up within this many cells. meat: food a grub becomes. */
export const UG={
  buried_stone:{w:3,h:3,cut:1,block:1,name:'Buried stone',what:'A stone embedded in the soil',eff:'Too hard to dig: tunnels go round it'},
  boulder:     {w:6,h:4,cut:1,block:1,name:'Boulder',what:'A big rock buried deep down',eff:'Too hard to dig: a large obstacle the tunnels skirt'},
  fossil:      {w:3,h:3,cut:1,find:1,name:'Fossil',what:'The remains of something that lived long ago',eff:'A find: unearthed when a tunnel reaches it'},
  root_mass:   {w:4,h:4,cut:1,hard:2.6,abs:.6,hold:4,name:'Root mass',what:'A tangle of thick roots from the plants above',eff:'Slow to dig; holds the ceiling up (no cave-ins nearby)'},
  grub:        {w:2,h:2,cut:0,meat:3,name:'Beetle grub',what:'A fat pale grub curled in the soil',eff:'Food: diggers who reach it carry it home as meat'},
  clay:        {w:3,h:3,cut:0,hard:2.2,abs:.08,name:'Clay',what:'Smooth, dense grey-blue clay',eff:'Slow to dig; holds water, so puddles pool above it'}
};
export const UKEYS=Object.keys(UG);
/* generation per biome. Counts are per 10,000 underground cells (min: at least this many on any map).
   bands: strata boundaries as depth fractions; amp: how far they wander; wob: cell-level interfingering. */
export const UGEN={
  forest:{nest:{grubs:2,stones:1,fossil:1},bands:[.14,.38,.7],amp:.06,wob:.03,stones:26,clusters:4,clusterN:[2,5],boulders:1.6,clay:2.4,lens:[4,9],fossils:1.4,fossilMin:3,grubs:14,grubMin:4,treeRoots:[1,3],logRoots:1,extraRoots:0,
          damp:[.15,.55],caliche:null,dryTop:0,humus:0},
  desert:{nest:{grubs:1,stones:2,fossil:1},bands:[.12,.36,.7],amp:.035,wob:.02,stones:44,clusters:8,clusterN:[3,6],boulders:3,clay:.8,lens:[3,6],fossils:1.8,fossilMin:3,grubs:3,grubMin:2,treeRoots:[0,0],logRoots:1,extraRoots:0,
          damp:[-.25,.7],caliche:[[.2,2.4],[.52,1.8]],dryTop:.3,humus:0},
  jungle:{nest:{grubs:3,stones:1,fossil:1},bands:[.18,.42,.72],amp:.07,wob:.035,stones:10,clusters:2,clusterN:[2,4],boulders:1,clay:4,lens:[5,10],fossils:1,fossilMin:3,grubs:22,grubMin:5,treeRoots:[2,4],logRoots:2,extraRoots:4,
          damp:[.45,.45],caliche:null,dryTop:0,humus:1}
};
/* soil and moisture effects on the sim */
export const UGS={
  reveal:2,          // things show once a tunnel or chamber is this close (cells, any direction)
  caliche:2.2,       // dig time in a caliche (hard cemented) band, desert
  drySand:.8,        // dig time in dry desert topsoil
  humus:.9,          // dig time in damp jungle humus
  dampAbs:.45,       // damp soil soaks up this much less water
  dampHold:.12,      // how much a damp chamber's soil adds to its stability (vs the dry-soil collapse threshold .15)
  clayDamp:.45,      // moisture added right next to clay
  bandRoots:.22,     // trees and logs within this share of the map height of the cross-section's line grow root masses
  coreRoom:[3,2.5]   // no stone or boulder within the founding chambers' ellipses grown by this (x, y), so they can grow
};

/* the founding nest's five chambers: [name, cx, cy, rx, ry, role] (terrain.js carves them; generation seeds finds round them) */
export function nestLayout(){
  const D=sim.H-G,Y=f=>Math.round(G+f*D),X=o=>Math.round(sim.ex+o*sim.SC),R=v=>v*Math.sqrt(sim.SC);
  return[['Queen',X(-7),Y(.8),R(5),R(2.6),'queen'],['Nursery, shallow',X(-14),Y(.2),R(5),R(2.4),'nursery'],['Nursery, deep',X(13),Y(.6),R(5),R(2.4),'nursery'],
    ['Granary',X(14),Y(.34),R(6),R(2.6),'granary'],['Midden',X(-25),Y(.47),R(4),R(2.4),'midden']];
}
const BI={forest:1,desert:2,jungle:3};
export const ugSeed=(v=UV)=>mixSeed(sim.col.seed>>>0,v,sim.W,sim.H,BI[sim.col.biome]||1,0x0d16);
const sm=t=>{t=t<0?0:t>1?1:t;return t*t*(3-2*t)};

/* ---- geometry ---- */
export function eachFoot(it,cb){
  const U=UG[it.k],w=U.w,h=U.h;
  for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++){
    if(U.cut&&(dx===0||dx===w-1)&&(dy===0||dy===h-1))continue;
    cb((it.y+dy)*sim.W+it.x+dx,it.x+dx,it.y+dy);
  }
}
export const ugCentre=it=>({x:it.x+UG[it.k].w/2,y:it.y+UG[it.k].h/2});

/* ===================== generation =====================
   genUG(v): strata (origS), brightness (uV), hardness (uH), moisture (uM) and the item list, all from the seed.
   legacy: an older save being upgraded keeps its own strata, so no caliche (it would not line up with them). */
export function genUG(v=UV,legacy=false){
  const W=sim.W,H=sim.H,N=W*H,bio=sim.col.biome,D=UGEN[bio]||UGEN.forest,seed=ugSeed(v),s=k=>mixSeed(seed,k),DH=H-G;
  const origS=new Uint8Array(N),uV=new Float32Array(N),uH=new Uint8Array(N).fill(32),uM=new Uint8Array(N);
  const dep=y=>(y-G)/DH;
  /* 1. strata with wandering, interfingering boundaries */
  const sB=s(1),sW=s(2),bnd=[new Float32Array(W),new Float32Array(W),new Float32Array(W)];
  for(let x=0;x<W;x++)for(let k=0;k<3;k++)bnd[k][x]=D.bands[k]+(fbm(x,k*53.1,sB+k,14+k*4,3)-.5)*2*D.amp;
  for(let y=G;y<H;y++)for(let x=0;x<W;x++){
    const d=dep(y)+(fbm(x,y,sW,5,2)-.5)*2*D.wob;
    origS[y*W+x]=d<bnd[0][x]?1:d<bnd[1][x]?2:d<bnd[2][x]?3:4;
  }
  /* 2. caliche: broken hard pale bands at set depths (desert) */
  const cal=new Uint8Array(N);
  if(D.caliche&&!legacy){
    const sc=s(3);let bi=0;
    for(const [dc,th] of D.caliche){bi++;
      for(let x=0;x<W;x++){
        if(fbm(x,bi*91.7,sc+bi,9,2)<.42)continue;   // gaps: the band is broken up
        const yc=G+dc*DH+(fbm(x,bi*13.3,sc+7*bi,20,2)-.5)*8,t=th*(.55+.9*fbm(x,bi*7.7,sc+13*bi,6,2));
        for(let y=Math.floor(yc-t/2);y<=Math.ceil(yc+t/2);y++)if(y>G+1&&y<H-2&&Math.abs(y-yc)<=t/2)cal[y*W+x]=1;
      }
    }
  }
  /* 3. items */
  const R=mkRng(s(4)),items=[],occ=new Int32Array(N),A=W*DH/1e4;
  const cnt=d=>{const t=d*A,f=Math.floor(t);return f+(R()<t-f?1:0)},ri=r=>r[0]+((R()*(r[1]-r[0]+1))|0);
  function place(k,x0,y0,f){
    const U=UG[k];x0=Math.round(x0);y0=Math.round(y0);
    if(x0<2||y0<G+2||x0+U.w>W-2||y0+U.h>H-2)return null;
    const it={k,x:x0,y:y0,f:f==null?(R()*4)|0:f,m:R()<.5?1:0,id:items.length,st:0};let ok=true;
    eachFoot(it,j=>{if(occ[j])ok=false;
      if(U.block)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const q=occ[j+dy*W+dx];if(q&&UG[items[q-1].k].block)ok=false}});   // a gap between obstacles
    if(!ok)return null;
    eachFoot(it,j=>{occ[j]=it.id+1});items.push(it);return it;
  }
  const tryPlace=(k,x,y,tries=6,r=2)=>{for(let t=0;t<tries;t++){const p=place(k,x+(t?(R()-.5)*2*r:0),y+(t?(R()-.5)*2*r:0));if(p)return p}return null};
  const yAt=d=>G+d*DH,rx=()=>2+R()*(W-8);
  const depthPick=(d0,d1,bias)=>{for(let t=0;t<8;t++){const d=d0+R()*(d1-d0);if(R()<(bias>0?.25+.75*(d-d0)/(d1-d0):1))return d}return d0+R()*(d1-d0)};
  /* 3-. round the founding chambers, just past their room to grow, where the colony digs first: a few grubs and stones,
     and a fossil beside the deep chambers (so the fossil goal can be reached in a normal game) */
  for(const [,cx,cy,crx,cry] of nestLayout()){const deep=dep(cy)>.5;
    const ring=(k,g0,g1)=>{for(let t=0;t<8;t++){const a=R()*TAU,g=g0+R()*(g1-g0),U=UG[k];if(place(k,cx+dcos(a)*(crx+g)-U.w/2,cy+dsin(a)*(cry+g*.7)-U.h/2))return}};
    for(let j=0;j<D.nest.grubs;j++)if(!deep||j===0)ring('grub',3.5,6);
    for(let j=0;j<D.nest.stones;j++)ring('buried_stone',UGS.coreRoom[0]+2.5,UGS.coreRoom[0]+6);
    if(deep&&D.nest.fossil)ring('fossil',4,7);
  }
  /* 3a. root masses under the surface's trees and logs near the cross-section's line, plus extra jungle tangles */
  const roots=[];
  {const SR=sim.col.wg?surfaceRoots():{trees:[],logs:[]},band=Math.max(8,UGS.bandRoots*H);
    const grow=(x,n,maxD)=>{let px=x-2+(R()-.5)*2,py=G+2+R()*2;for(let c=0;c<n;c++){const p=tryPlace('root_mass',px,py,5,1.5);if(p)roots.push(p);px+=(R()<.5?-1:1)*(1+R()*2.5);py+=3+R()*2.5;if(dep(py)>maxD)break}};
    for(const t of SR.trees){const pr=1-Math.abs(t.y-sim.ey)/band;if(pr<=0)continue;grow(t.x,Math.max(1,Math.round(ri(D.treeRoots)*(.4+.6*pr))),.34)}
    for(const l of SR.logs){const pr=1-Math.abs(l.y-sim.ey)/band;if(pr<=0)continue;grow(l.x,Math.max(1,Math.round(D.logRoots*pr+R()*.6)),.2)}
    for(let c=0,n=cnt(D.extraRoots);c<n;c++){const p=tryPlace('root_mass',rx(),yAt(.02+R()*.18),4,3);if(p)roots.push(p)}
  }
  /* 3b. clay lenses: tiles of clay laid in a flat, slightly tilted ellipse */
  const clays=[];
  for(let c=0,n=cnt(D.clay);c<n;c++){
    const a=D.lens[0]+R()*(D.lens[1]-D.lens[0]),b=1.6+R()*1.6,cx=rx()+1,cy=yAt(bio==='desert'?.3+R()*.6:.18+R()*.72),tilt=(R()-.5)*.22;
    for(let ty=-Math.ceil(b);ty<=Math.ceil(b);ty+=3)for(let tx=-Math.ceil(a)+((ty/3)&1?1.5:0);tx<=a;tx+=3){
      if((tx/a)**2+(ty/b)**2>1.05)continue;const p=place('clay',cx+tx-1,cy+ty+tx*tilt-1);if(p)clays.push(p);
    }
  }
  /* 3c. boulders, deep */
  for(let c=0,n=cnt(D.boulders);c<n;c++)tryPlace('boulder',rx(),yAt(depthPick(.45,.95,1)),6,4);
  /* 3d. buried stones: clusters (gravel pockets) and scattered ones, both commoner with depth */
  for(let c=0,n=cnt(D.clusters);c<n;c++){
    let x=rx(),y=yAt(depthPick(.12,.95,1));const m=ri(D.clusterN);
    for(let j=0;j<m;j++){const p=tryPlace('buried_stone',x,y,6,2.5);if(p){x=p.x+(R()-.5)*7;y=p.y+(R()-.5)*5}}
  }
  for(let c=0,n=cnt(D.stones);c<n;c++)tryPlace('buried_stone',rx(),yAt(depthPick(.06,.96,1)),4,3);
  /* 3e. fossils: rare and deep */
  for(let c=0,n=Math.max(D.fossilMin,cnt(D.fossils)),t=0;c<n&&t<n*12;t++)if(tryPlace('fossil',rx(),yAt(depthPick(.5,.96,1)),3,3))c++;
  /* 3f. grubs: near roots (root masses and the fine roots' depth), shallow to mid */
  for(let c=0,n=Math.max(D.grubMin,cnt(D.grubs)),t=0;c<n&&t<n*12;t++){
    let p=null;
    if(roots.length&&R()<.65){const o=roots[(R()*roots.length)|0];p=tryPlace('grub',o.x+1+(R()-.5)*9,o.y+1+(R()-.3)*7,4,1.5)}
    else p=tryPlace('grub',rx(),yAt(.04+R()*.46),3,3);
    if(p)c++;
  }
  /* 4. moisture: damp deep down and beside clay, damp humus in the jungle, dry near the surface in the desert */
  const cm=new Float32Array(N),tmp=new Float32Array(N),r=3;
  for(const c of clays)eachFoot(c,j=>{cm[j]=1});
  for(let y=G;y<H;y++){let acc=0;const o=y*W;for(let x=-r;x<W;x++){if(x+r<W)acc+=cm[o+x+r];if(x-r-1>=0)acc-=cm[o+x-r-1];if(x>=0)tmp[o+x]=acc}}
  for(let x=0;x<W;x++){let acc=0;for(let y=G-r;y<H;y++){if(y+r<H&&y+r>=G)acc+=tmp[(y+r)*W+x];if(y-r-1>=G)acc-=tmp[(y-r-1)*W+x];if(y>=G)cm[y*W+x]=acc/((2*r+1)**2)}}
  const sM=s(5),sV=s(6),sN=s(7);
  for(let y=G;y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x,d=dep(y),st=origS[i];
    let m=D.damp[0]+D.damp[1]*d+(fbm(x,y,sM,11,2)-.5)*.16+cm[i]*UGS.clayDamp*2.2;
    if(D.dryTop&&d<D.dryTop)m-=(D.dryTop-d)*1.5;
    if(D.humus&&st===1)m+=.12;
    m=clamp(m,0,1);uM[i]=Math.round(m*255);
    let v=.84+vnoise(x/5.3,y/5.3,sV)*.18+hash2(x,y,sN)*.1;
    v*=1-.2*m;
    if(cal[i]){v*=1.17;uH[i]=Math.round(32*UGS.caliche)}
    else if(bio==='desert'&&st===1&&m<.1){v*=1.04;uH[i]=Math.round(32*UGS.drySand)}
    else if(D.humus&&st===1)uH[i]=Math.round(32*UGS.humus);
    uV[i]=v;
  }
  return{origS,uV,uH,uM,items,cal};
}

/* ===================== per-cell lookups for the sim ===================== */
export const ugItem=j=>{const a=sim.ugAt;if(!a)return null;const q=a[j];return q?sim.ug[q-1]:null};
export function ugBlock(j){const a=sim.ugAt;if(!a)return false;const q=a[j];return q>0&&!!UG[sim.ug[q-1].k].block}
/* a cell the colony can dig: soil, and not a stone or boulder */
export function diggable(j){const s=sim.soil[j];return s>=1&&s<=4&&!ugBlock(j)}
/* dig time multiplier: hard bands and dry sand (uH), clay and root masses */
export function digMul(j){let m=sim.uH?sim.uH[j]/32:1;const it=ugItem(j);if(it&&UG[it.k].hard)m*=UG[it.k].hard;return m}
/* water soaked up by the soil under a wet cell: clay holds it, damp soil takes less */
export const ugAbs=j=>sim.uAbs?sim.uAbs[j]/128:1;
/* moisture 0-1 */
export const ugDamp=j=>sim.uM?sim.uM[j]/255:0;
/* true when a root mass (any of its cells still soil) lies in the rectangle */
export function ugHold(x0,y0,x1,y1){
  const a=sim.ugAt;if(!a)return false;
  x0=Math.max(0,x0);y0=Math.max(G,y0);x1=Math.min(sim.W-1,x1);y1=Math.min(sim.H-1,y1);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const j=y*sim.W+x,q=a[j];if(q&&sim.ug[q-1].k==='root_mass'&&sim.soil[j]!==0)return true}
  return false;
}
/* the per-cell grids, from the list (items left out or eaten don't count) */
export function ugBuild(){
  const N=sim.N;
  if(!sim.ugAt||sim.ugAt.length!==N){sim.ugAt=new Int32Array(N);sim.uAbs=new Uint8Array(N)}else sim.ugAt.fill(0);
  for(let i=0;i<N;i++)sim.uAbs[i]=Math.round(128*(1-UGS.dampAbs*ugDamp(i)));
  for(const it of sim.ug){if(it.st&GONE)continue;const a=UG[it.k].abs;eachFoot(it,j=>{sim.ugAt[j]=it.id+1;if(a!=null)sim.uAbs[j]=Math.round(sim.uAbs[j]*a)})}
}
function changed(it){sim.ugDirty=true;if(sim.ugCh.length<8192)sim.ugCh.push(it.id);else sim.ugChFull=true}
/* an item is seen when an open cell lies within UGS.reveal cells of its footprint */
function seenFrom(it){
  const U=UG[it.k],r=UGS.reveal,W=sim.W;
  for(let y=Math.max(G,it.y-r);y<=Math.min(sim.H-1,it.y+U.h-1+r);y++)for(let x=Math.max(0,it.x-r);x<=Math.min(W-1,it.x+U.w-1+r);x++)if(sim.soil[y*W+x]===0)return true;
  return false;
}
/* fresh tunnel or chamber cell i (called by carve): reveal what is near, reach what it touches */
export function ugCarve(i){
  const a=sim.ugAt;if(!a)return;
  const W=sim.W,x=i%W,y=(i/W)|0,r=UGS.reveal;
  for(let dy=-r;dy<=r;dy++){const yy=y+dy;if(yy<G||yy>=sim.H)continue;
    for(let dx=-r;dx<=r;dx++){const xx=x+dx;if(xx<0||xx>=W)continue;const q=a[yy*W+xx];if(!q)continue;
      const it=sim.ug[q-1];if(it.st&GONE)continue;
      if(!(it.st&RV)){it.st|=RV;changed(it)}
      if(Math.abs(dx)+Math.abs(dy)<=1&&!(it.st&FD))reach(it,i);
    }}
}
function reach(it,i){
  it.st|=FD;changed(it);const c=ugCentre(it);
  if(it.k==='grub'){
    it.st|=GONE;eachFoot(it,j=>{if(sim.ugAt[j]===it.id+1)sim.ugAt[j]=0});
    sim.uFood.push({x:i%sim.W,y:(i/sim.W)|0,k:'meat',amt:UG.grub.meat});sim.dirty=true;sim.col.grubs=(sim.col.grubs||0)+1;
    hooks.audio.play('pick',{x:c.x,y:c.y,L:'U'});
    if(sim.col.grubs<=3||sim.col.grubs%10===0)logEvent(sim.col.grubs===1?'Diggers broke into a beetle grub: meat for the colony':`Diggers found a beetle grub (${sim.col.grubs} so far): meat`);
  }else if(it.k==='fossil'){
    sim.col.fossils=(sim.col.fossils||0)+1;const nm=fossilName(it);
    hooks.audio.play('victory',{x:c.x,y:c.y,L:'U'});hooks.toast(`A find! The diggers unearthed ${nm.toLowerCase()}`);
    logEvent(`Fossil unearthed: ${nm.toLowerCase()}, ${Math.round((c.y-G)/(sim.H-G)*100)}% of the way down`);
  }
}
export const FOSSILS=['An ammonite shell','Tiny fossil bones','A fossil leaf','A fossil trilobite'];
export const fossilName=it=>FOSSILS[(it.f|0)%FOSSILS.length];

/* the dig planner: a grub or fossil seen through the soil but not yet reached gets a short spur dug to it (at most
   LURE cells), so what the player glimpses gets found. Returns the cells to dig, from the tunnel side, or null. */
const LURE=4;
export function ugLure(){
  const W=sim.W,planned=new Set(sim.digPlan.map(p=>p.i));
  for(const it of sim.ug){
    if((it.st&(GONE|FD))||!(it.st&RV)||(it.k!=='grub'&&it.k!=='fossil'))continue;
    const own=new Set(),par=new Map();let fr=[];eachFoot(it,j=>own.add(j));
    for(const j of own)for(const o of sim.NB4){const k=j+o;if(own.has(k)||par.has(k))continue;if(sim.soil[k]===0)return null;if(diggable(k)&&inbU(k%W,(k/W)|0)){par.set(k,-1);fr.push(k)}}
    if([...par.keys()].some(k=>planned.has(k)))continue;
    for(let d=1;d<=LURE&&fr.length;d++){const nx=[];
      for(const i of fr)for(const o of sim.NB4){const k=i+o;if(own.has(k)||par.has(k))continue;
        if(sim.soil[k]===0&&((k/W)|0)>G){const path=[];for(let c=i;c>=0;c=par.get(c))path.push(c);return path}
        if(diggable(k)&&inbU(k%W,(k/W)|0)){par.set(k,i);nx.push(k)}}
      fr=nx}
  }
  return null;
}

/* ===================== settling against the nest, and validation =====================
   Run once the founding chambers and shaft are carved (new colony), or against an older save's tunnels (upgrade).
   - stones and boulders: none within 2 cells of an open cell, nor in the founding chambers' room to grow (core)
   - grubs and fossils: none within sight (2 cells) of an open cell, so every find comes from digging
   - clay and root masses: none on an open cell (they may sit beside the nest)
   - then every diggable cell must be reachable by digging from the entrance: obstacles walling off a pocket go
   Items left out are marked GONE (and saved as such). Returns what it did, for the tests. */
export function ugSettle(core){
  const W=sim.W,H=sim.H,N=sim.N,near=new Uint8Array(N).fill(9),q=new Int32Array(N);let h=0,t=0;
  for(let i=G*W;i<N;i++)if(sim.soil[i]===0){near[i]=0;q[t++]=i}
  while(h<t){const i=q[h++],d=near[i];if(d>=3)continue;const x=i%W,y=(i/W)|0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||yy<G||xx>=W||yy>=H)continue;const j=yy*W+xx;if(near[j]>d+1){near[j]=d+1;q[t++]=j}}}
  const CH=core?sim.CH.slice(0,5):[],[ax,ay]=UGS.coreRoom;let left=0;
  for(const it of sim.ug){if(it.st&GONE)continue;const U=UG[it.k],lim=U.block||U.find||it.k==='grub'?2:0;let bad=false;
    eachFoot(it,(j,x,y)=>{if(near[j]<=lim)bad=true;if(U.block)for(const c of CH)if(((x+.5-c.cx)/(c.rx+ax))**2+((y+.5-c.cy)/(c.ry+ay))**2<=1)bad=true});
    if(bad){it.st|=GONE;left++}}
  ugBuild();
  const pockets=ugPockets(true);
  for(const it of sim.ug)if(!(it.st&GONE)&&!(it.st&RV)&&seenFrom(it))it.st|=RV;   // quietly: clay and roots beside the founding nest
  return{left,...pockets};
}
/* cells the dig planner can work in: inside the margins it uses (terrain.js inb) */
const inbU=(x,y)=>x>=2&&x<=sim.W-3&&y>=G+3&&y<=sim.H-3;
/* every diggable cell reachable by digging from the entrance (4-connected through open and diggable cells)? fix: obstacles
   that touch an unreachable pocket are taken out (GONE) until there is none, up to 8 passes. */
export function ugPockets(fix){
  const W=sim.W,H=sim.H,N=sim.N,seen=new Uint8Array(N),q=new Int32Array(N);let removed=0,lost=0;
  for(let pass=0;pass<8;pass++){
    seen.fill(0);let h=0,t=0;const s=sim.entI;seen[s]=1;q[t++]=s;
    while(h<t){const i=q[h++];for(let k=0;k<4;k++){const j=i+sim.NB4[k],x=j%W,y=(j/W)|0;if(seen[j]||y<G||y>=H-1||x<1||x>=W-1)continue;
      if(sim.soil[j]===0||(diggable(j)&&inbU(x,y))){seen[j]=1;q[t++]=j}}}
    lost=0;const bad=new Uint8Array(N);
    for(let y=G+3;y<=H-3;y++)for(let x=2;x<=W-3;x++){const j=y*W+x;if(!seen[j]&&diggable(j)){lost++;bad[j]=bad[j-1]=bad[j+1]=bad[j-W]=bad[j+W]=1}}
    if(!lost||!fix)break;
    let hit=0;for(const it of sim.ug){if(it.st&GONE||!UG[it.k].block)continue;let b=false;eachFoot(it,j=>{if(bad[j])b=true});if(b){it.st|=GONE;hit++}}
    removed+=hit;if(!hit)break;ugBuild();
  }
  return{removed,lost};
}
/* tests: are the founding chambers and the shaft open and reachable, and nothing hard in or next to them? */
export function ugReport(){
  const W=sim.W,N=sim.N,seen=new Uint8Array(N),q=new Int32Array(N);let h=0,t=0;seen[sim.entI]=1;q[t++]=sim.entI;
  while(h<t){const i=q[h++];for(let k=0;k<4;k++){const j=i+sim.NB4[k];if(j>=G*W&&j<N&&!seen[j]&&sim.soil[j]===0){seen[j]=1;q[t++]=j}}}
  let chLost=0,blockNear=0,shaft=true;
  for(let c=0;c<Math.min(5,sim.CH.length);c++)for(const i of sim.CH[c].cells)if(!seen[i])chLost++;
  for(let y=G;y<G+3;y++)if(sim.soil[y*W+sim.ex]!==0)shaft=false;
  for(let i=G*W;i<N;i++)if(sim.soil[i]===0){const x=i%W,y=(i/W)|0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const yy=y+dy,xx=x+dx;if(yy<G||yy>=sim.H||xx<0||xx>=W)continue;if(ugBlock(yy*W+xx))blockNear++}}
  const n={};for(const it of sim.ug)if(!(it.st&GONE))n[it.k]=(n[it.k]||0)+1;
  return{chLost,shaft,blockNear,pockets:ugPockets(false).lost,count:n,gone:sim.ug.filter(it=>it.st&GONE).length};
}

/* ===================== new colony ===================== */
/* step 1, before the founding chambers are carved: strata and the static grids */
export function ugBegin(){
  sim.ugAt=null;sim.uAbs=null;sim.ugCh=[];sim.ugChFull=false;
  const g=genUG(UV);sim.col.ugv=UV;sim.col.ugOld=0;sim.col.fossils=0;sim.col.grubs=0;
  sim.origS.set(g.origS);sim.uV.set(g.uV);sim.uH=g.uH;sim.uM=g.uM;sim.ug=g.items;
  for(let i=G*sim.W;i<sim.N;i++)sim.soil[i]=g.origS[i];
}
/* step 2, after carving: settle the items round the nest */
export function ugFinish(){const r=ugSettle(true);sim.ugCh=[];sim.ugDirty=true;return r}

/* ===================== save =====================
   Only the item states that differ from generation: ids seen (rv), reached (fd) and gone. uH, uM, ugAt and uAbs are never
   saved; uV and origS are left out of saves of worlds generated by this version (save.js), and rebuilt from the seed. */
const ids=b=>{const o=[];for(const it of sim.ug||[])if(it.st&b)o.push(it.id);return o};
export function ugSave(){if(!sim.col.ugv)return undefined;return{v:sim.col.ugv,rv:ids(RV),fd:ids(FD),gone:ids(GONE)}}
/* d: the save's ug record; layers: which of uV/origS the save carries. A world from this generator version is rebuilt
   as it was; anything else (no record, or another version) is upgraded: today's items, settled against its tunnels. */
export function ugRestore(d,layers){
  sim.ugCh=[];sim.ugChFull=false;sim.ugDirty=true;
  const same=Number.isInteger(sim.col.ugv)&&sim.col.ugv===UV&&d&&typeof d==='object';
  const g=genUG(UV,!same||!!sim.col.ugOld);
  sim.uH=g.uH;sim.uM=g.uM;sim.ug=g.items;
  if(!layers.uV)sim.uV=g.uV;if(!layers.origS)sim.origS=g.origS;
  if(same){
    const set=(a,b)=>{if(Array.isArray(a))for(const i of a)if(Number.isInteger(i)&&sim.ug[i])sim.ug[i].st|=b};
    set(d.rv,RV);set(d.fd,FD);set(d.gone,GONE);ugBuild();return{upgraded:false};
  }
  sim.col.ugv=UV;sim.col.ugOld=1;   // an older world: keep saving its own uV and origS
  const r=ugSettle(false);return{upgraded:true,...r};
}
/* the page: the item under a tap (revealed ones only; the smallest wins) */
export function ugHit(x,y){
  let best=null,ba=1e9;
  for(const it of sim.ug||[]){if(!(it.st&RV)||it.st&GONE)continue;const U=UG[it.k];
    if(x>=it.x-.3&&x<=it.x+U.w+.3&&y>=it.y-.3&&y<=it.y+U.h+.3&&U.w*U.h<ba){ba=U.w*U.h;best=it}}
  return best;
}
/* worker -> page: items as compact rows, and back */
export const ugPack=L=>(L||[]).map(it=>[UKEYS.indexOf(it.k),it.x,it.y,it.f,it.m,it.st]);
export const ugUnpack=R=>(R||[]).map((a,id)=>({k:UKEYS[a[0]],x:a[1],y:a[2],f:a[3],m:a[4],id,st:a[5]}));
