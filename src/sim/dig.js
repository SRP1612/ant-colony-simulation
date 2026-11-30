/* Digging: dig plans, new chambers and their jobs, shaft widening, hand carving and blocking, cave-in bypasses, ceiling collapse. */
import {CGR,CMI,CQ,G,HARD,ROMAN,S} from '../config.js';
import {capOf,midCap} from './fields.js';
import {cellFilled} from './species.js';
import {hooks} from './hooks.js';
import {logEvent,popB,sim} from './state.js';
import {datan2,INF} from '../util/math.js';
import {rnd} from '../util/rng.js';
import {adjAir,carve,inb,nearAir} from '../world/terrain.js';
import {diggable,digMul,UG,ugBlock,ugDamp,ugHold,ugLure,UGS} from '../world/underground.js';
/* ===================== digging ===================== */
function nextDig(){
  const prev=sim.digCh;sim.digT=-1;sim.digCh=-1;sim.col.digWiden=false;sim.col.digBypass=false;
  for(let t=0;t<sim.digPlan.length;t++){const p=sim.digPlan[t];if(sim.soil[p.i]===0||sim.roots[p.i]===2||ugBlock(p.i)){sim.digPlan.splice(t--,1);continue}if(adjAir(p.i)){sim.digT=p.i;sim.digCh=p.ch;sim.col.digWiden=!!p.widen;sim.col.digBypass=!!p.bypass;sim.digPlan.splice(t,1);break}}
  if(sim.digT<0)sim.digPlan=[];
  if(prev>=0&&sim.CH[prev]&&sim.CH[prev].pending&&sim.digCh!==prev&&!sim.digPlan.some(q=>q.ch===prev))assignRole(prev);
  sim.dirty=true;
}
/* a finished chamber gets a job from whatever the colony is short of */
export function assignRole(c){
  const ch=sim.CH[c];ch.pending=false;
  if(ch.cells.length<4){ch.role='';ch.name='';return}
  setRole(c,neededRole()||'spare');
}
export function neededRole(){
  const nr=r=>{let n=0;for(const h of sim.CH)if(h.role===r)n++;return n},mx=Math.round(4*popB());   // v1.4: counted, not filtered (this runs every tick); more of each on big maps
  if(sim.col.midden>midCap()*.75&&nr('midden')<mx)return 'midden';   // waste first: an overflowing midden breeds disease
  if(sim.col.food+sim.col.leaf>capOf('granary')*5*.75&&nr('granary')<mx)return 'granary';
  if(sim.brood.length>capOf('nursery')*.9&&nr('nursery')<mx)return 'nursery';
  return '';
}
const roleName=(r,n)=>r==='spare'?'Spare chamber':r==='granary'?`${sim.col.species==='leafcutter'?'Fungus garden':'Granary'} ${ROMAN[n]||n}`:r==='midden'?`Midden ${ROMAN[n]||n}`:`Nursery ${ROMAN[n]||n}`;
export function setRole(c,r,quiet){   // quiet (v1.7): the Keeper reassigned it, the caller says so
  const ch=sim.CH[c];ch.role=r;const n=sim.CH.filter(h=>h.role===r).length;
  ch.name=roleName(r,n);
  sim.dirty=true;if(r!=='spare'&&!quiet){hooks.toast(`New chamber: ${ch.name}`);logEvent(`${ch.name} carved`)}
}
/* v1.7: after the Keeper reassigns a chamber, number each role afresh in chamber order (Granary I, II, ...). The founding
   chambers keep their own names while they keep their founding job, and take their place in the count. */
const FOUND=['queen','nursery','nursery','granary','midden'];
const foundName=c=>c===3&&sim.col.species==='leafcutter'?'Fungus garden':['Queen','Nursery, shallow','Nursery, deep','Granary','Midden'][c];
export function renumberRoles(){
  const n={},founding=c=>c<FOUND.length&&FOUND[c]===sim.CH[c].role;
  sim.CH.forEach((ch,c)=>{if(founding(c)&&ch.role!=='queen'){n[ch.role]=(n[ch.role]||0)+1;ch.name=foundName(c)}});   // the founding chambers count first
  sim.CH.forEach((ch,c)=>{
    if(founding(c)||ch.pending||!ch.role||ch.role==='queen')return;
    if(ch.role==='spare'){ch.name='Spare chamber';return}
    n[ch.role]=(n[ch.role]||0)+1;ch.name=roleName(ch.role,n[ch.role]);
  });
  sim.dirty=true;
}
/* v1.5: a grub or fossil glimpsed through the soil gets a short spur dug to it, ahead of other work (checked every 6 s) */
export function lureDig(){
  if(sim.digPlan.some(p=>p.lure))return;
  const L=ugLure();if(!L)return;
  sim.digPlan.unshift(...L.map(i=>({i,ch:-1,lure:true})));if(sim.digT<0)nextDig();
}
/* traffic-driven widening: the busiest single-file tunnel cell gets a second lane */
export function findWiden(){
  let best=-1,bt=40;
  for(let i=(G+2)*sim.W;i<sim.N-sim.W;i++){
    if(sim.soil[i]!==0||sim.cham[i]>=0||sim.traffic[i]<=bt)continue;
    const vert=sim.soil[i-sim.W]===0||sim.soil[i+sim.W]===0;
    if(vert?(sim.soil[i-1]===0||sim.soil[i+1]===0):(sim.soil[i-sim.W]===0||sim.soil[i+sim.W]===0))continue;
    best=i;bt=sim.traffic[i];
  }
  if(best<0)return;
  const vert=sim.soil[best-sim.W]===0||sim.soil[best+sim.W]===0,opts=vert?[best+1,best-1]:[best+sim.W,best-sim.W];
  if(rnd()<.5)opts.reverse();
  for(const j of opts)if(diggable(j)&&inb(j)&&!sim.digPlan.some(q=>q.i===j)){sim.digPlan.unshift({i:j,ch:-1,widen:true});if(sim.digT<0)nextDig();return}
}
function expand(c,n){
  const ch=sim.CH[c],cand=new Set();if(ch.locked)return;   // v1.7: the Keeper is holding this chamber's size
  for(const i of ch.cells)for(const o of sim.NB4){const j=i+o;if(diggable(j)&&inb(j))cand.add(j)}
  const sc=j=>((j%sim.W-ch.cx)/2)**2+(((j/sim.W)|0)-ch.cy)**2+rnd()*2;
  [...cand].map(j=>[sc(j),j]).sort((p,q)=>p[0]-q[0]).slice(0,n).forEach(p=>sim.digPlan.push({i:p[1],ch:c}));
}
function tunnelPlan(force){
  let s=-1;
  for(let t=0;t<80;t++){const j=G*sim.W+((rnd()*(sim.N-G*sim.W))|0);if(sim.soil[j]===0&&sim.cham[j]<0&&((j/sim.W)|0)>G+4&&inb(j)){s=j;break}}
  if(s<0)return;
  let x=s%sim.W,y=(s/sim.W)|0,d=[[1,0],[-1,0],[0,1]][(rnd()*3)|0],added=0;const len=8+((rnd()*12*Math.sqrt(sim.SC))|0);
  for(let t=0;t<len*3&&added<len;t++){
    if(rnd()<.3)d=rnd()<.4?[0,1]:[rnd()<.5?1:-1,0];
    let j=(y+d[1])*sim.W+x+d[0];if(!inb(j))break;
    if(ugBlock(j)){   // v1.5: a buried stone or boulder ahead: turn and go round it
      const alt=d[1]?[[1,0],[-1,0]]:[[0,1],[0,-1]];if(rnd()<.5)alt.reverse();let ok=false;
      for(const e of alt){const k=(y+e[1])*sim.W+x+e[0];if(inb(k)&&!ugBlock(k)){d=e;j=k;ok=true;break}}
      if(!ok)break;
    }
    x+=d[0];y+=d[1];if(sim.soil[j]!==0){sim.digPlan.push({i:j,ch:-1});added++}
  }
  if(added<3){sim.digPlan=[];return}
  sim.col.tunnels++;
  if((force||rnd()<.5)&&sim.CH.length<12+8*sim.SC&&!sim.CH.some(h=>h.pending)){
    const B=popB(),rx=3.3*Math.sqrt(B),ry=2.2*Math.sqrt(B),bx=B>1?Math.ceil(rx):3,by=B>1?Math.ceil(ry):2;   // v1.4: roomier chambers on big maps
    /* v1.5: the room is the part of the ellipse that can be dug and is joined to the tunnel's end; a spot crowded with
       stones (more than CHAMBER_BLOCK of it) gets no chamber, so rooms open where the soil is clear */
    const inE=(xx,yy)=>((xx-x)/rx)**2+((yy-y)/ry)**2<=1,ok=new Map();let nb=0,ne=0;
    for(let yy=y-by;yy<=y+by;yy++)for(let xx=x-bx;xx<=x+bx;xx++){const j=yy*sim.W+xx;if(!inE(xx,yy)||!inb(j))continue;ne++;if(ugBlock(j))nb++;else if(sim.soil[j]===0||diggable(j))ok.set(j,Math.hypot(xx-x,yy-y))}
    if(ne&&nb<=ne*CHAMBER_BLOCK){
      const s0=y*sim.W+x,keep=new Set([s0]),q=[s0];
      while(q.length){const i=q.pop();for(const o of sim.NB4){const j=i+o;if(ok.has(j)&&!keep.has(j)){keep.add(j);q.push(j)}}}
      const bl=[];for(const j of keep)if(diggable(j))bl.push([ok.has(j)?ok.get(j):0,j]);
      const c=sim.CH.length;sim.CH.push({name:'',cx:x,cy:y,rx,ry,cells:[],role:'',pending:true,locked:false});
      bl.sort((p,q)=>p[0]-q[0]).forEach(p=>sim.digPlan.push({i:p[1],ch:c}));
    }
  }
}
const CHAMBER_BLOCK=.2;   // v1.5: share of a planned chamber's ellipse that may be stone before the spot is given up
export function planDig(){
  sim.col.planCD=2;sim.digPlan=sim.digPlan.filter(p=>p.widen||p.bypass||p.rubble||p.lure);
  const need=neededRole();
  tunnelPlan(!!need);
  const ex=Math.round(8*popB());if(!sim.digPlan.length&&need==='midden')expand(CMI,ex);else if(!sim.digPlan.length&&need==='granary')expand(CGR,ex);
  nextDig();
}
export function dig(a,dt){
  if(sim.digT<0)return;
  const st=sim.soil[sim.digT],tx=sim.digT%sim.W,ty=(sim.digT/sim.W)|0;
  if(st===0){nextDig();return}
  if(Math.abs(tx-a.cx)+Math.abs(ty-a.cy)!==1)return; // field not rebuilt yet
  a.ang=datan2(ty-a.cy,tx-a.cx);
  sim.dprog[sim.digT]+=dt*.7*(.75+S.moist/100*.5)/(HARD[st]*digMul(sim.digT));   // v1.5: clay, root masses, caliche dig slowly
  if(rnd()<dt*2)hooks.audio.play('dig',{x:a.x,y:a.y,L:'U'});
  if(sim.dprog[sim.digT]>=1){sim.dprog[sim.digT]=0;if(sim.col.blocked)sim.col.blocked.delete(sim.digT);carve(tx,ty,sim.digCh);if(sim.col.digWiden)sim.col.widened++;a.carry=2;nextDig()}
}
function relocate(a){const j=nearAir(a.cy*sim.W+a.cx);if(j>=0){a.cx=a.tx=j%sim.W;a.cy=a.ty=(j/sim.W)|0;a.x=a.cx+.5;a.y=a.cy+.5;a.mv=0}}
function cv1(x,y){const i=y*sim.W+x;if(diggable(i)){carve(x,y);sim.col.handCarved++;hooks.audio.play('carve')}}
export function handCarve(x,y,first){
  if(y<=G||y>=sim.H-2||x<2||x>sim.W-3)return;
  if(!first&&sim.lastCarve&&Math.abs(sim.lastCarve.x-x)===1&&Math.abs(sim.lastCarve.y-y)===1)cv1(sim.lastCarve.x,y); // keep hand tunnels walkable (4-connected)
  cv1(x,y);sim.lastCarve={x,y};
}
export function blockCell(x,y){
  if(y<=G+1||y>=sim.H-1||x<1||x>sim.W-2)return;
  const i=y*sim.W+x,q=sim.col.queen;
  if(sim.soil[i]!==0||i===sim.entI||(q.cx===x&&q.cy===y))return;
  sim.soil[i]=sim.origS[i]||2;sim.water[i]=0;sim.dprog[i]=0;sim.traffic[i]=0;
  if(sim.cham[i]>=0){const ch=sim.CH[sim.cham[i]],k2=ch.cells.indexOf(i);if(k2>=0)ch.cells.splice(k2,1);sim.cham[i]=-1}
  hooks.paintCell(i);
  for(const a of sim.ants)if(a.L==='U'&&((a.cx===x&&a.cy===y)||(a.mv&&a.tx===x&&a.ty===y)))relocate(a);
  for(const b of sim.brood)if(!b.carried&&b.x===x&&b.y===y){const j=nearAir(i);if(j>=0){b.x=j%sim.W;b.y=(j/sim.W)|0}}
  for(let k2=sim.corpses.length-1;k2>=0;k2--)if(sim.corpses[k2].x===x&&sim.corpses[k2].y===y)sim.corpses.splice(k2,1);
  if(sim.repletes.length||sim.sprouts.length)cellFilled(i);   // v1.7: a replete there bursts into honeydew; a sprout is buried
  sim.col.blocked.add(i);sim.dirty=true;
}
/* after a cave-in: flag trapped ants, then plan the shortest bypass that avoids the fresh rubble */
export function bypass(){
  const fe=sim.fields.ent;let tc=0;
  for(const a of sim.ants)if(a.L==='U'&&fe[a.cy*sim.W+a.cx]>=INF){a.panic=Math.max(a.panic,2.5);a.trapT=4;tc++}
  sim.col.trapped=tc;
  let cut=false;for(let i=(G+1)*sim.W;i<sim.N;i++)if(sim.soil[i]===0&&fe[i]>=INF&&(sim.cham[i]>=0||tc)){cut=true;break}
  const blocked=sim.col.blocked;sim.col.blocked=new Set();
  if(!cut)return;
  const par=new Int32Array(sim.N).fill(-2),q=new Int32Array(sim.N);let h=0,t=0,hit=-1;
  for(let i=G*sim.W;i<sim.N;i++)if(sim.soil[i]===0&&fe[i]<INF){par[i]=-1;q[t++]=i}
  while(h<t&&hit<0){const i=q[h++];for(let k2=0;k2<4;k2++){const j=i+sim.NB4[k2];if(j<0||j>=sim.N||par[j]!==-2)continue;
    if(sim.soil[j]===0){if(fe[j]>=INF){par[j]=i;hit=j;break}continue}
    if(diggable(j)&&inb(j)&&!blocked.has(j)){par[j]=i;q[t++]=j}}}
  if(hit<0)return;
  const path=[];for(let i=par[hit];i>=0&&sim.soil[i]!==0;i=par[i])path.push(i);
  path.reverse();
  sim.digPlan.unshift(...path.map(i=>({i,ch:-1,bypass:true})));sim.col.bypasses++;
  if(sim.digT<0)nextDig();
  hooks.toast(`Cave-in! Excavators are digging a ${path.length}-cell bypass`);logEvent(`Cave-in: ${path.length}-cell bypass planned${tc?`, ${tc} ants trapped`:''}`);
}
/* soil stability: wide, unsupported ceilings in dry soil crack and then fall in */
export function stability(){
  const desert=sim.col.biome==='desert';
  for(let c=0;c<sim.CH.length;c++){
    const ch=sim.CH[c];if(c===CQ||ch.pending||ch.cells.length<8){ch.stress=0;continue}
    const rows=new Map();let x0=sim.W,x1=0,y0=sim.H,y1=0;
    for(const i of ch.cells){const x=i%sim.W,y=(i/sim.W)|0;let L=rows.get(y);if(!L)rows.set(y,L=[]);L.push(x);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    let best=0,bx=0;
    for(const xs of rows.values()){xs.sort((p,q)=>p-q);let run=1;for(let t=1;t<=xs.length;t++){if(t<xs.length&&xs[t]===xs[t-1]+1)run++;else{if(run>best){best=run;bx=xs[t-1]-(run>>1)}run=1}}}
    let sup=false,near=false;
    for(let y=y0-4;y<=y1+3&&!sup;y++)for(let x=x0-4;x<=x1+4;x++){if(x<0||x>=sim.W||y<0||y>=sim.H)continue;const r=sim.roots[y*sim.W+x];if(!r)continue;near=true;if(x>=x0-1&&x<=x1+1&&y>=y0-2&&y<=y1+1){sup=true;break}}
    if(!sup&&ugHold(x0-UG.root_mass.hold,y0-UG.root_mass.hold,x1+UG.root_mass.hold,y1+1))sup=true;   // v1.5: a root mass holds the ceiling up
    let dm=0;for(let t=0;t<ch.cells.length;t+=4)dm+=ugDamp(ch.cells[t]);dm/=Math.ceil(ch.cells.length/4);   // v1.5: damp soil around the chamber holds
    const deep=(ch.cy-G)/(sim.H-G),mo=sim.col.soilM+(desert&&deep>.45?.12:0)+(near?.06:0)+dm*UGS.dampHold,lim=desert&&deep<.4?6:7;
    if(best>lim&&!sup&&mo<.15){
      ch.stress=(ch.stress||0)+.06*(1+(best-lim)*.2)*(1+(.15-mo)*4);
      if(ch.stress>=1){ch.stress=0;collapse(c,bx)}
    }else ch.stress=Math.max(0,(ch.stress||0)-.05);
  }
}
export function collapse(c,bx){
  const ch=sim.CH[c];let top=sim.H;for(const i of ch.cells)if(i%sim.W===bx)top=Math.min(top,(i/sim.W)|0);
  const pil=ch.cells.filter(i=>i%sim.W===bx);
  for(const i of pil){blockCell(i%sim.W,(i/sim.W)|0);sim.roots[i]=2;hooks.paintCell(i)}   // a pillar of packed rubble shores up the span
  const rub=[];let bot=0;for(const i of ch.cells)bot=Math.max(bot,(i/sim.W)|0);
  for(let dy=0;dy<(bot-top>=4?2:1);dy++)for(let dx=-3;dx<=3;dx++){if(!dx)continue;const x=bx+dx,y=top+dy,i=y*sim.W+x;if(sim.soil[i]===0&&sim.cham[i]===c){blockCell(x,y);rub.push(i)}}
  rub.sort((p,q)=>((q/sim.W)|0)-((p/sim.W)|0));sim.digPlan.push(...rub.map(i=>({i,ch:c,rubble:true})));
  for(const a of sim.ants)if(a.L==='U'&&Math.abs(a.cx-bx)<6&&Math.abs(a.cy-top)<5)a.panic=Math.max(a.panic,1.5);
  sim.col.collapses++;sim.col.checkBypass=true;sim.dirty=true;if(sim.digT<0)nextDig();
  hooks.audio.play('collapse',{x:bx+.5,y:top+.5,L:'U'});hooks.buzz(40);
  hooks.toast(`Collapse in ${ch.name||'a chamber'}! Dry soil gave way`);logEvent(`Ceiling collapsed in ${ch.name||'a chamber'} (dry soil): excavators are clearing ${rub.length} cells of rubble`);
}
