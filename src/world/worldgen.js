/* Procedural surface (v1.4 worldgen): ground fields and prop placement, for any map size.
   Everything here draws from its own stream (noise.js), seeded by mixSeed(colony seed, PV, W, H, biome), so the
   same colony seed always grows the same surface and a save can rebuild it instead of storing it.
   The fields keep the old ones' value distribution (matchDist), so the share of moss, puddles and sandy ground the
   sim was balanced for stays the same; only the shapes are new:
     forest  canopy zones (dappled shade, leaf litter and twigs under the trees) and grassy clearings
     desert  wind-ripple dunes, pale gravel flats with stones and pebbles, olive scrub with dry tufts
     jungle  dark wet hollows (puddles first when it rains, toadstools) between dense moss */
import {BIO,sim} from '../sim/state.js';
import {clamp,dcos,dsin,TAU} from '../util/math.js';
import {fbm,hash2,matchDist,mixSeed,mkRng,vnoise} from './noise.js';
import {CLEAR,clearOf,eachCover,eachFoot,PROPS,rebuildProps,stamp,validateReach} from './props.js';

export const PV=1;   // generator version: saved with the colony; bump it whenever generation changes
const BI={forest:1,desert:2,jungle:3};
export const genSeed=(v=PV)=>mixSeed(sim.col.seed>>>0,v,sim.W,sim.H,BI[sim.col.biome]||1);
const sm=t=>{t=t<0?0:t>1?1:t;return t*t*(3-2*t)};

/* ===================== placement table (counts per 10,000 surface cells) ===================== */
export const WG={
  forest:{logs:1.5,trees:7,treeLitter:[2,5],treeTwig:[0,2],outcrops:1.6,outStones:[1,2],outPeb:[1,3],lonePeb:2,tufts:9,tuftN:[2,4],dampMush:.6,logMush:.5,logTwig:.7,logLitter:.6,edgeLitter:2,twigs:1},
  desert:{logs:.15,trees:0,treeLitter:[0,0],treeTwig:[0,0],outcrops:4.5,outStones:[1,3],outPeb:[2,4],lonePeb:10,tufts:7,tuftN:[1,3],dampMush:0,logMush:0,logTwig:.3,logLitter:0,edgeLitter:0,twigs:.25},
  jungle:{logs:3,trees:8,treeLitter:[1,4],treeTwig:[0,1],outcrops:.8,outStones:[1,2],outPeb:[0,2],lonePeb:1,tufts:5,tuftN:[2,3],dampMush:2.4,logMush:.85,logTwig:.5,logLitter:.6,edgeLitter:4,twigs:.6}
};
export const SPACING={log:14,tree:9,outcrop:9};

/* ===================== ground fields ===================== */
export function genFields(v=PV){
  const W=sim.W,H=sim.H,N=W*H,bio=sim.col.biome,seed=genSeed(v),s=k=>mixSeed(seed,k);
  const A=new Float32Array(N),B=new Float32Array(N),V=new Float32Array(N),Z=new Float32Array(N);
  const s1=s(1),s2=s(2),s3=s(3),s4=s(4),s5=s(5),s6=s(6),s7=s(7),s8=s(8);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x,wx=x+(fbm(x,y,s1,24,2)-.5)*12,wy=y+(fbm(x,y,s2,24,2)-.5)*12;   // domain warp: organic, not blobby
    const big=fbm(wx,wy,s3,30,3),mid=fbm(wx,wy,s4,10,3),fine=vnoise(x/3.1,y/3.1,s5),gr=hash2(x,y,s6);
    let a,b,v,z;
    if(bio==='desert'){
      z=sm((fbm(wx,wy,s7,22,2)-.5)/.1);                             // gravel flats
      /* dunes: long crests across the wind, a gentle lit windward slope and a short shaded lee face */
      const ph=(x*.83+y*.56)/8+mid*3.2,t=ph-Math.floor(ph),lit=t<.78?t/.78:(1-t)/.22,du=(1-z)*sm((fbm(wx,wy,s8,40,2)-.3)/.25);
      a=.55*big+.45*mid;                                            // high = olive scrub
      b=.5*mid+.2*fine+.3*lit*du+.35*gr*z;
      v=.92+.08*gr+(lit-.55)*.2*du+z*(gr-.5)*.3;
    }else if(bio==='jungle'){
      z=sm((.44-big)/.12);                                          // wet hollows in the low ground
      a=.55*mid+.45*fbm(wx,wy,s7,15,2)+.08*z;
      b=.45*mid+.35*fine+.25-.5*z;
      v=.86+.2*gr-.2*z;
    }else{
      z=sm((big-.47)/.17);                                          // tree canopy
      a=.62*(1-big)+.38*mid;                                        // clearings are mossy and grassy
      b=.55*fbm(x,y,s8,6,2)+.45*fine;
      v=.87+.2*gr-.1*z+.07*z*sm((fine-.6)/.15);                     // dappled shade under the trees
    }
    A[i]=a;B[i]=b;V[i]=clamp(v,.7,1.2);Z[i]=z;
  }
  /* the old fields were smooth value noise of uniform lattice values: sample that distribution and match it */
  const R=mkRng(s(9)),ref=new Float32Array(4096);
  for(let j=0;j<ref.length;j++){const a=R(),b=R(),c=R(),d=R(),tx=R(),ty=R(),sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);ref[j]=a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy}
  const fa=matchDist(A,ref),fb=matchDist(B,ref);for(let i=0;i<N;i++){A[i]=fa(A[i]);B[i]=fb(B[i])}
  return{tA:A,tB:B,tV:V,zone:Z};
}

/* ===================== props ===================== */
/* v1.5: where the last genProps() put its trees (not drawn: canopy shade) and logs, so underground generation
   (underground.js) can grow root masses beneath them. Read only; no effect on the surface or its random stream. */
let lastRoots={trees:[],logs:[]};
export const surfaceRoots=()=>lastRoots;
export function genProps(F,v=PV){
  const W=sim.W,H=sim.H,N=W*H,bio=sim.col.biome,D=WG[bio]||WG.forest,R=mkRng(mixSeed(genSeed(v),77)),area=N/1e4,mo=BIO().moss;
  const occ=new Uint8Array(N),out=[],logs=[];
  const ri=(r)=>r[0]+((R()*(r[1]-r[0]+1))|0),cnt=d=>{const t=d*area,f=Math.floor(t);return f+(R()<t-f?1:0)};
  const at=(f,x,y)=>f[clamp(y|0,0,H-1)*W+clamp(x|0,0,W-1)];
  const damp=(x,y)=>bio==='jungle'?at(F.zone,x,y)>.45:bio==='forest'&&at(F.tB,x,y)<.36&&at(F.tA,x,y)>mo-.06;
  function frame(k,x,y){
    switch(k){
      case 'log':return bio==='desert'?3:R()<(bio==='forest'?.14:.06)?3:(R()*3)|0;
      case 'stone':return bio==='desert'?[0,1,3][(R()*3)|0]:damp(x,y)&&R()<.6?2:(R()*4)|0;
      case 'grass_tuft':return bio==='desert'?(R()<.25?2:3):(R()*2)|0;   // lush frames; the seasons dry them (props.js)
      default:return(R()*4)|0;
    }
  }
  function place(k,x,y){
    const P=PROPS[k],blk=!!P.block,rot=P.rot,r=rot==='hv'?(R()<.65?0:1):rot==='any'?(R()*4)|0:0,m=R()<.5?1:0;
    if(blk){x=Math.floor(x)+.5;y=Math.floor(y)+.5}else{x=Math.round(x*4)/4;y=Math.round(y*4)/4}
    const w=r&1?P.h:P.w,h=r&1?P.w:P.h,e=blk?CLEAR.edgeB:.5;
    if(x-w/2<e||y-h/2<e||x+w/2>W-e||y+h/2>H-e||!clearOf(x,y,blk))return null;
    const p={k,x,y,f:0,r,m};let ok=true;
    if(blk){eachFoot(p,j=>{for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(occ[j+dy*W+dx])ok=false});eachCover(p,j=>{if(occ[j]===2)ok=false})}
    else eachCover(p,j=>{if(occ[j])ok=false});
    if(!ok)return null;
    eachCover(p,j=>{if(!occ[j])occ[j]=1});if(blk)eachFoot(p,j=>{occ[j]=2});
    p.f=p.b=frame(k,x,y);p.id=out.length;out.push(p);return p;
  }
  const near=(k,x,y,r0,r1,tries=6)=>{for(let t=0;t<tries;t++){const a=R()*TAU,d=r0+R()*(r1-r0),p=place(k,x+dcos(a)*d,y+dsin(a)*d);if(p)return p}return null};
  const poisson=(n,minD,ok,list=[])=>{for(let t=0,got=0;t<n*40&&got<n;t++){const x=3+R()*(W-6),y=3+R()*(H-6);if(!ok(x,y)||list.some(q=>Math.hypot(q.x-x,q.y-y)<minD))continue;list.push({x,y});got++}return list};

  /* 1. logs: rare and big, solitary, along the canopy edge (forest), anywhere lush (jungle), a weathered snag on desert scrub */
  for(const c of poisson(cnt(D.logs),SPACING.log,(x,y)=>bio==='forest'?at(F.zone,x,y)>.25&&R()<.9:bio==='desert'?at(F.tA,x,y)>mo-.04:R()<.85)){
    const p=place('log',c.x,c.y);if(p)logs.push(p);
  }
  /* 2. stone outcrops: 1-3 stones a few cells apart, ringed by pebbles; desert outcrops sit on the gravel flats */
  for(const c of poisson(cnt(D.outcrops),SPACING.outcrop,(x,y)=>bio!=='desert'||at(F.zone,x,y)>.35||R()<.2)){
    let last=place('stone',c.x,c.y);if(!last)continue;
    for(let s=1,n=ri(D.outStones);s<n;s++){const q=near('stone',last.x,last.y,3.2,5,8);if(q)last=q}
    for(let s=0,n=ri(D.outPeb);s<n;s++)near('pebbles',c.x,c.y,3,6);
  }
  /* 3. trees (not drawn: the canopy is the dappled shade): leaf litter and twigs drift under each */
  const trees=D.trees?poisson(cnt(D.trees),SPACING.tree,(x,y)=>bio==='forest'?at(F.zone,x,y)>.55:at(F.zone,x,y)<.5&&at(F.tA,x,y)>mo-.1):[];
  for(const t of trees){
    for(let s=0,n=ri(D.treeLitter);s<n;s++)near('leaf_litter',t.x,t.y,1,4.5);
    for(let s=0,n=ri(D.treeTwig);s<n;s++)near('twig',t.x,t.y,2,5);
  }
  /* 4. beside each log: a twig or two, a drift of litter, toadstools 2-4 cells from its edge */
  for(const l of logs){
    const along=l.r&1?[0,1]:[1,0],side=[along[1],along[0]];
    const by=(k,a0,a1,s0,s1)=>{for(let t=0;t<6;t++){const a=a0+R()*(a1-a0),sd=(R()<.5?-1:1)*(s0+R()*(s1-s0));if(place(k,l.x+along[0]*a+side[0]*sd,l.y+along[1]*a+side[1]*sd))return true}return false};
    if(R()<D.logTwig)by('twig',-3,3,2.2,3.4);
    if(R()<D.logLitter)by('leaf_litter',-3.5,3.5,2.4,3.5);
    if(R()<D.logMush){for(let s=0,n=1+((R()*3)|0);s<n;s++)by('mushrooms',-3,3,2,3.5)}
  }
  /* 5. grass tufts in loose clumps: moss edges and clearings (forest, jungle), olive scrub (desert) */
  for(let c=0,n=cnt(D.tufts),t=0;c<n&&t<n*30;t++){
    const x=3+R()*(W-6),y=3+R()*(H-6),a=at(F.tA,x,y);
    const ok=bio==='desert'?a>mo-.03:bio==='jungle'?a>mo&&at(F.zone,x,y)<.3:(a>mo-.02&&a<mo+.14)||(a>mo&&R()<.35);
    if(!ok)continue;c++;
    for(let s=0,m=ri(D.tuftN);s<m;s++)near('grass_tuft',x,y,s?1.4:0,s?2.6:.01,4);
  }
  /* 6. toadstools in damp spots (jungle hollows, wet forest moss) */
  for(let c=0,n=cnt(D.dampMush),t=0;c<n&&t<n*40;t++){
    const x=3+R()*(W-6),y=3+R()*(H-6);if(!damp(x,y))continue;c++;
    for(let s=0,m=1+((R()*3)|0);s<m;s++)near('mushrooms',x,y,s?1.2:0,s?2.2:.01,4);
  }
  /* 7. leaf litter along the moss/litter edges (jungle, forest) */
  for(let c=0,n=cnt(D.edgeLitter),t=0;c<n&&t<n*40;t++){const x=3+R()*(W-6),y=3+R()*(H-6);if(Math.abs(at(F.tA,x,y)-mo)>.05)continue;c++;near('leaf_litter',x,y,0,1.5,3)}
  /* 8. lone pebbles on open sand and litter (desert gravel first), a few stray twigs */
  for(let c=0,n=cnt(D.lonePeb),t=0;c<n&&t<n*30;t++){const x=3+R()*(W-6),y=3+R()*(H-6);if(bio==='desert'?at(F.zone,x,y)<.3&&R()<.6:at(F.tA,x,y)>mo)continue;c++;place('pebbles',x,y)}
  for(let c=0,n=cnt(D.twigs);c<n;c++)place('twig',3+R()*(W-6),3+R()*(H-6));
  lastRoots={trees:trees.map(t=>({x:t.x,y:t.y})),logs:logs.map(l=>({x:l.x,y:l.y,r:l.r}))};
  return out;
}

/* new colony: fields, props, footprints, then the reachability check (run once, from init) */
export function genWorld(){
  const F=genFields();sim.tA.set(F.tA);sim.tB.set(F.tB);sim.tV.set(F.tV);
  sim.col.wg=PV;sim.col.wgT=0;sim.col.wgSeason='';sim.col.wgRained=0;sim.propGone=[];
  sim.props=genProps(F);for(const p of sim.props)if(PROPS[p.k].block)stamp(p);
  return validateReach();
}
/* a saved generated world: rebuild the fields it didn't store and the base prop list */
export function regenWorld(needFields){
  const v=sim.col.wg,F=genFields(v);
  if(needFields){sim.tA=F.tA;sim.tB=F.tB;sim.tV=F.tV}
  return genProps(F,v);
}
export {rebuildProps};
