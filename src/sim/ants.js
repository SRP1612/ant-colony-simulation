/* Ant behaviour: underground brains and movement, surface foraging, steering on pheromones, death. */
import {CGR,CMI,CQ,G,KQ,QKEY} from '../config.js';
import {fight} from './combat.js';
import {dig} from './dig.js';
import {capOf,chooseNursery,needsMove,scented} from './fields.js';
import {hooks} from './hooks.js';
import {raidS} from './rival.js';
import {fillRepletes} from './species.js';
import {hypGE,hypGT,hypLT,near} from './grid.js';
import {popB,sim,SPC} from './state.js';
import {clamp,datan2,dcos,dexp,dsin,INF,PI,TAU} from '../util/math.js';
import {rnd} from '../util/rng.js';
import {pickCell} from '../world/terrain.js';
export function mkAnt(role,caste,cx,cy,age=0){
  const a={id:sim.nid++,role,caste,L:'U',cx,cy,tx:cx,ty:cy,x:cx+.5,y:cy+.5,mv:0,ang:rnd()*TAU,carry:0,cq:1,energy:.7+rnd()*.3,age,
    life:role==='queen'?1e12:(caste==='major'?520:430)+rnd()*300,timer:0,rest:0,panic:0,hs:0,fs:0,st:'',item:null,dest:-1,dumpR:4,
    hp:caste==='queen'?6:caste==='major'?2.5:1,target:null,task:0};
  sim.ants.push(a);return a;
}
function setMove(a,j){a.tx=j%sim.W;a.ty=(j/sim.W)|0;a.mv=1}
function wanderAny(a){const j=a.cy*sim.W+a.cx+sim.NB4[(rnd()*4)|0];if(sim.soil[j]===0)setMove(a,j)}
function wanderIn(a,c){const j=a.cy*sim.W+a.cx+sim.NB4[(rnd()*4)|0];if(sim.soil[j]===0&&sim.cham[j]===c)setMove(a,j)}
function stepField(a,f,arrive=0){
  if(!f){wanderAny(a);return false}   // v1.5 rival-scale: a chamber that just became a nursery has no field until the next rebuild (crashed on XL)
  const i=a.cy*sim.W+a.cx,d=f[i];
  if(d<=arrive)return true;
  if(d>=INF||rnd()<.05){wanderAny(a);return false}
  let best=-1,bd=d;const s=(rnd()*4)|0;
  for(let k=0;k<4;k++){const j=i+sim.NB4[(k+s)&3];if(sim.soil[j]===0&&f[j]<bd){bd=f[j];best=j}}
  if(best>=0)setMove(a,best);
  return false;
}
function stepGreedy(a,tx,ty){
  const i=a.cy*sim.W+a.cx,s=(rnd()*4)|0;let best=-1,bd=Math.abs(a.cx-tx)+Math.abs(a.cy-ty);
  for(let k=0;k<4;k++){const j=i+sim.NB4[(k+s)&3];if(sim.soil[j]!==0)continue;const d=Math.abs(j%sim.W-tx)+Math.abs(((j/sim.W)|0)-ty);if(d<bd){bd=d;best=j}}
  if(best>=0)setMove(a,best);else wanderAny(a);
}
function idleIn(a,c){const i=a.cy*sim.W+a.cx;if(sim.cham[i]!==c)stepField(a,sim.fields[c]);else if(rnd()<.3)wanderIn(a,c)}
export function uMove(a,dt){
  if(!a.mv)return true;
  const sp=(a.role==='queen'?1.2:3.6*SPC().spd)*(sim.water[a.ty*sim.W+a.tx]>.4?.45:1)*(a.panic>0?1.6:1)*dt*popB();   // v1.4: big maps have more, smaller cells: ants cross more of them per second
  const tx=a.tx+.5,ty=a.ty+.5,dx=tx-a.x,dy=ty-a.y,d=Math.hypot(dx,dy);
  if(d<=sp){a.x=tx;a.y=ty;a.cx=a.tx;a.cy=a.ty;a.mv=0;sim.traffic[a.cy*sim.W+a.cx]+=1;return true}
  a.x+=dx/d*sp;a.y+=dy/d*sp;a.ang=datan2(dy,dx);return false;
}
function toSurface(a){a.L='S';a.x=sim.ex+.5+(rnd()-.5);a.y=sim.ey+.5+(rnd()-.5);a.ang=rnd()*TAU;a.hs=1;a.fs=0;a.timer=0;a.st='out';a.dumpR=2.5+rnd()*4;hooks.audio.play('exit',{x:a.x,y:a.y,L:'S'})}
function toUnder(a){a.L='U';a.cx=sim.ex;a.cy=G;a.x=sim.ex+.5;a.y=G+.5;a.mv=0;a.timer=0;a.st='';a.target=null;if(!a.carry&&a.role!=='soldier')a.rest=1+rnd()*2;else if(a.role==='soldier')a.rest=6+rnd()*6;hooks.audio.play('enter',{x:a.x,y:a.y,L:'U'})}
/* ===================== ant brains ===================== */
function corpseDuty(a){
  const f=sim.fields.corpse;if(!f||f[a.cy*sim.W+a.cx]>=INF)return false;
  if(stepField(a,f)){const k=sim.corpses.findIndex(c=>c.x===a.cx&&c.y===a.cy);if(k>=0){sim.corpses.splice(k,1);a.carry=4;hooks.audio.play('pick',{x:a.x,y:a.y,L:a.L})}sim.dirty=true}
  return true;
}
function placeBrood(b,c){
  let j=pickCell(c);for(let t=0;t<6&&sim.water[j]>.3;t++)j=pickCell(c);
  b.x=j%sim.W;b.y=(j/sim.W)|0;b.ch=c;b.carried=false;
}
/* trophallaxis: a nurse carries a crop-full of food to the queen and regurgitates it */
function feedQueen(a,ci){
  const q=sim.col.queen;
  if(sim.col.feeder!==a.id||q.energy>=.97||sim.col.food<.2){a.task=0;if(sim.col.feeder===a.id)sim.col.feeder=0;return false}
  if(sim.cham[ci]!==CQ){stepField(a,sim.fields[CQ]);return true}
  if(Math.abs(a.cx-q.cx)+Math.abs(a.cy-q.cy)<=1){
    a.ang=datan2(q.cy-a.cy,q.cx-a.cx);q.energy=Math.min(1,q.energy+.3);sim.col.food-=.2;sim.col.fed++;
    a.task=0;sim.col.feeder=0;hooks.audio.play('eat',{x:a.x,y:a.y,L:a.L});return true;
  }
  stepGreedy(a,q.cx,q.cy);return true;
}
export function brainU(a,dt){
  const ci=a.cy*sim.W+a.cx;
  if(a.energy<(a.role==='queen'?.25:.45)&&sim.col.food>.25){sim.col.food-=.25;a.energy=1;hooks.audio.play('eat',{x:a.x,y:a.y,L:a.L})} // queen self-feeds only as a fallback
  if(a.panic>0){wanderAny(a);return}
  if(a.carry===4){if(stepField(a,sim.fields.mid)){sim.col.midden++;a.carry=0;if(a.ck==='sprout')a.ck='';hooks.audio.play('drop',{x:a.x,y:a.y,L:a.L})}return}
  if(a.carry===1){if(stepField(a,sim.fields.gran)){if(a.ck==='leaf'){sim.col.leaf+=a.cq;sim.col.leafIn+=a.cq}else if(sim.col.species==='honeypot'&&(a.ck==='honeydew'||a.ck==='cactus_fruit')){const q=a.cq*1.25;sim.col.food+=fillRepletes(q);sim.col.foodIn+=q-a.cq}else sim.col.food+=a.cq;sim.col.foodIn+=a.cq;if(a.ck==='meat')sim.col.protein+=a.cq;if(a.ck==='honeydew')sim.col.honey+=a.cq;a.carry=0;a.ck='';a.rest=2+rnd()*3;hooks.audio.play('store',{x:a.x,y:a.y,L:a.L})}return}
  if(sim.wormE&&sim.fields.worm&&!a.carry&&a.role!=='nurse'&&a.role!=='queen'&&a.role!=='alate'&&sim.fields.worm[ci]<18*Math.sqrt(sim.SC)){   // swarm the earthworm
    if(Math.abs(a.cx-(sim.wormE.x|0))<=1&&Math.abs(a.cy-(sim.wormE.y|0))<=1){a.ang=datan2(sim.wormE.y-a.y,sim.wormE.x-a.x);sim.wormE.hp-=dt*(a.caste==='major'?.5:.18)*SPC().dmg;a.bite=.5;if(rnd()<dt*.5)hooks.audio.play('worm',{x:sim.wormE.x,y:sim.wormE.y,L:'U'});return}
    stepField(a,sim.fields.worm);return;
  }
  if(a.raid&&(a.role==='soldier'||a.role==='forager')){if(sim.col.plugged||!sim.col.raid)a.raid=0;else{if(stepField(a,sim.fields.ent))toSurface(a);return}}
  if(!a.carry&&sim.fields.corpse&&a.role!=='queen'&&a.role!=='alate'&&sim.fields.corpse[ci]<=3&&corpseDuty(a))return;   // anyone passing a dead nestmate takes it to the midden
  if(sim.uFood.length&&sim.fields.uf&&!a.carry&&(a.role==='forager'||a.role==='scout'||a.role==='excavator'&&sim.digT<0)&&sim.fields.uf[ci]<30*Math.sqrt(sim.SC)){   // root honeydew or worm meat in the tunnels
    if(stepField(a,sim.fields.uf)){const k2=sim.uFood.findIndex(u=>u.x===a.cx&&u.y===a.cy);if(k2>=0){const u=sim.uFood[k2];u.amt--;a.carry=1;a.cq=u.k==='meat'?2.5:2;a.ck=u.k;hooks.audio.play('pick',{x:a.x,y:a.y,L:a.L});if(u.amt<=0){sim.uFood.splice(k2,1);sim.dirty=true}}else sim.dirty=true}
    return;
  }
  /* v1.7: a seed sprouting in a wet granary: an idle worker nearby pulls it out and takes it to the midden */
  if(sim.sprouts.length&&sim.fields.sprout&&!a.carry&&a.task!=='feed'&&(a.role==='forager'||a.role==='scout'||a.role==='nurse'||a.role==='excavator'&&sim.digT<0)&&sim.fields.sprout[ci]<14*Math.sqrt(sim.SC)){
    if(stepField(a,sim.fields.sprout)){const k2=sim.sprouts.findIndex(p=>p.x===a.cx&&p.y===a.cy);if(k2>=0){sim.sprouts.splice(k2,1);a.carry=4;a.ck='sprout';sim.col.sproutsCleared++;hooks.audio.play('pick',{x:a.x,y:a.y,L:a.L})}sim.dirty=true}
    return;
  }
  switch(a.role){
    case 'queen':if(sim.cham[ci]!==CQ)stepField(a,sim.fields[CQ]);else if(rnd()<.15)wanderIn(a,CQ);break;
    case 'nurse':{
      if(a.carry===3){const b=a.item;if(!b||b.dead){a.item=null;a.carry=0;break}
        if(stepField(a,sim.fields[a.dest])){placeBrood(b,a.dest);a.item=null;a.carry=0;sim.dirty=true;hooks.audio.play('drop',{x:a.x,y:a.y,L:a.L})}break}
      if(a.task==='feed'&&feedQueen(a,ci))break;
      if(!sim.col.feeder&&sim.col.queen.energy<.82&&sim.col.food>.3){a.task='feed';sim.col.feeder=a.id;sim.col.feedT=sim.simT;feedQueen(a,ci);break}
      if(a.id%3===0&&corpseDuty(a))break;
      const fi=sim.fields.item;
      if(fi&&fi[ci]<INF){if(stepField(a,fi)){const b=sim.brood.find(b=>needsMove(b)&&b.x===a.cx&&b.y===a.cy);if(b){b.carried=true;a.item=b;a.carry=3;a.dest=chooseNursery();hooks.audio.play('pick',{x:a.x,y:a.y,L:a.L})}sim.dirty=true}break}
      if(corpseDuty(a))break;
      if(sim.col.species==='leafcutter'&&a.id%4===1&&sim.CH[CGR]&&sim.CH[CGR].role==='granary'){idleIn(a,CGR);break}   // v1.7: some nurses tend the fungus garden
      idleIn(a,sim.col.pref);break;
    }
    case 'excavator':{
      if(a.carry===2){if(stepField(a,sim.fields.ent)){if(sim.col.wantPlug||sim.col.plugged){a.carry=0;sim.col.plugP+=.08}else toSurface(a)}break}
      if(sim.col.wantPlug&&!sim.col.plugged){stepField(a,sim.fields.ent);break}
      if(sim.digT>=0&&sim.fields.dig){if(stepField(a,sim.fields.dig,1))dig(a,dt);break}
      if(corpseDuty(a))break;
      idleIn(a,sim.col.season==='Winter'?CQ:CGR);break;
    }
    case 'forager':case 'scout':
      if(sim.col.season==='Winter'&&a.id%8!==0){if(!corpseDuty(a))idleIn(a,CQ);break}   // winter: huddle by the queen, live off the granary
      if(a.rest>0||sim.col.plugged||sim.col.rain>.4||sim.col.heat||sim.col.threat&&a.role==='forager'&&rnd()<.5||a.role==='forager'&&a.id%5!==0&&sim.col.food+sim.col.leaf>capOf('granary')*5){if(!corpseDuty(a))idleIn(a,CGR);break}   // stores full: most foragers stay in
      if(stepField(a,sim.fields.ent))toSurface(a);break;
    case 'alate':
      if(sim.col.plugged){idleIn(a,CQ);break}
      if(stepField(a,sim.fields.ent))toSurface(a);break;
    case 'soldier':
      if(sim.col.threat&&!sim.col.plugged&&a.energy>.3){if(stepField(a,sim.fields.ent))toSurface(a);break}   // rally to a fight near the entrance
      if(sim.beacon&&sim.beacon.kind==='rally'&&!sim.col.plugged&&a.energy>.4&&!(a.rest>0)){if(stepField(a,sim.fields.ent))toSurface(a);break}   // v1.7: the Keeper's rally banner
      if(a.id%2===0||sim.col.plugged||a.rest>0){if(sim.fields.ent[ci]>5)stepField(a,sim.fields.ent);else if(rnd()<.4)wanderAny(a)}
      else if(stepField(a,sim.fields.ent))toSurface(a);
      break;
  }
}
export function sense(arr,a,off,blocked){const g=a.ang+off,x=a.x+dcos(g)*2.6,y=a.y+dsin(g)*2.6;if(x<0||y<0||x>=sim.W||y>=sim.H)return blocked;const j=(y|0)*sim.W+(x|0);return sim.rock[j]?blocked:arr[j]}
export function steer(a,arr,str){
  if(str>0){const l=sense(arr,a,-.55,-1),c=sense(arr,a,0,-1),r=sense(arr,a,.55,-1);if(Math.max(l,c,r)<.02)return;if(l>c&&l>=r)a.ang-=str;else if(r>c&&r>l)a.ang+=str}
  else{const l=sense(arr,a,-.55,99),c=sense(arr,a,0,99),r=sense(arr,a,.55,99);if(l<c&&l<=r)a.ang+=str;else if(r<c&&r<l)a.ang-=str}
}
export function turnTo(a,t,rate){const d=((t-a.ang+PI)%TAU+TAU)%TAU-PI;a.ang+=clamp(d,-rate,rate)}
export function tryFood(a){
  const x=a.x|0,y=a.y|0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const j=(y+dy)*sim.W+x+dx;if(j<0||j>=sim.N||sim.fAmt[j]<=0)continue;
    const q=sim.fQ[j],lc=!a.rival&&sim.col.species==='leafcutter';if(q===4&&!lc||q===1&&lc)continue;   // only leafcutters snip leaves, and they leave seeds alone
    sim.fAmt[j]-=1;if(sim.fAmt[j]<=0){sim.fAmt[j]=0;sim.fQ[j]=0;if(q===4)sim.col.leafCells--}
    a.carry=1;a.cq=q===3?2.5:q===5?2.2:q===2?1.6:q===4?1.3:1;a.ck=QKEY[q]||'seed';a.ang+=PI;a.fs=1;a.timer=0;
    if(q===4){a.snip=.6;hooks.audio.play('snip',{x:a.x,y:a.y,L:'S'})}else hooks.audio.play('pick',{x:a.x,y:a.y,L:'S'});return true;
  }
  return false;
}
/* aphid husbandry: stand by an aphid, stroke it, carry the honeydew home */
export function tryAphid(a){
  const x=a.x|0,y=a.y|0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const j=(y+dy)*sim.W+x+dx;if(j<0||j>=sim.N)continue;const q=sim.aphidAt[j];if(q<0)continue;const ap=sim.aphids[q];   // v1.4: aphids[-1] was a slow property lookup
    if(ap&&!ap.dead&&ap.hd>=1&&Math.abs(ap.x-a.x)<2&&Math.abs(ap.y-a.y)<2){a.tend=1.4;a.tendA=ap;return true}
  }
  return false;
}
export function tendStep(a,dt){
  if(!(a.tend>0))return false;
  a.tend-=dt;
  if(a.tend<=0){const ap=a.tendA;a.tendA=null;if(ap&&!ap.dead&&ap.hd>=1){ap.hd-=1;a.carry=1;a.cq=2;a.ck='honeydew';a.ang+=PI;a.fs=1.2;a.timer=0;hooks.audio.play('milk',{x:a.x,y:a.y,L:'S'})}}
  return true;
}
export function moveS(a,sp,dt){
  if(a.panic>0){a.ang+=(rnd()-.5)*1.2;sp*=1.6}
  sp*=1-sim.col.rain*.3;if(!a.rival&&a.kind!=='beetle')sp*=SPC().spd;sp*=popB();
  const nx=a.x+dcos(a.ang)*sp*dt,ny=a.y+dsin(a.ang)*sp*dt;
  if(nx<1||ny<1||nx>=sim.W-1||ny>=sim.H-1||sim.rock[(ny|0)*sim.W+(nx|0)])a.ang+=PI*.5+rnd()*PI;else{a.x=nx;a.y=ny}
  if(a.ang>TAU*4||a.ang<-TAU*4)a.ang%=TAU;
}
/* v1.7.1: the pasture nearest the entrance (within 25*SC) is the same for every guarding soldier in a tick (pastures
   only come and go in aphidTick, and never move), so it is worked out once per tick */
let gpKey=-1,gpT=-1,gpList=null,gpN=-1,gpP=null;
function guardPasture(){
  const P=sim.pastures;
  if(gpKey!==sim.tickN||gpT!==sim.simT||gpList!==P||gpN!==P.length){
    gpKey=sim.tickN;gpT=sim.simT;gpList=P;gpN=P.length;
    near.start(sim.ex,sim.ey,25*sim.SC);for(const p of P)near.try(p,p.x,p.y);gpP=near.best;near.best=null;
  }
  return gpP;
}
export function updS(a,dt){
  if(a.held>0){a.held-=dt;return}   // v1.3: snagged in a web or sliding into an antlion pit
  if(a.target&&fight(a,dt))return;
  if(tendStep(a,dt))return;
  if(a.snip>0){a.snip-=dt;return}   // a leafcutter snipping a fragment
  if(a.raid&&raidS(a,dt))return;
  a.timer+=dt;
  const dxn=sim.ex+.5-a.x,dyn=sim.ey+.5-a.y,toN=datan2(dyn,dxn),i=(a.y|0)*sim.W+(a.x|0);   // (the distance home, Math.hypot(dxn,dyn), is only ever compared: hypLT/GT/GE)
  let homeward=false,sp=5;
  switch(a.role){
    case 'forager':case 'scout':{
      const sc=a.role==='scout';
      if(a.carry===1){homeward=true;scented(i);sim.food[i]=Math.min(6,sim.food[i]+dt*4*a.fs*a.cq*(sc?1.5:1));a.fs*=dexp(-dt*.04);steer(a,sim.home,.1);turnTo(a,toN,dt*(.4+a.timer*.03/sim.SC));a.ang+=(rnd()-.5)*.12}
      else if(a.st==='home'||sim.col.heat||a.energy<.3||a.timer>(sc?120:75)*sim.SC){a.st='home';homeward=true;steer(a,sim.home,.1);turnTo(a,toN,dt*1.2);a.ang+=(rnd()-.5)*.1}
      else{
        scented(i);sim.home[i]=Math.min(5,sim.home[i]+dt*2.5*a.hs*(sc?.35:1));a.hs*=dexp(-dt*.05/sim.SC);
        if(sim.alarm[i]>.15)steer(a,sim.alarm,-.25);
        if(!sc)steer(a,sim.food,.12);
        a.ang+=(rnd()-.5)*(sc?.16:.2);
        if(sim.pastures.length){near.start(a.x,a.y,7);for(const p of sim.pastures){if(!p.ready)continue;near.try(p,p.x,p.y)}const bp=near.best;if(bp)turnTo(a,datan2(bp.y-a.y,bp.x-a.x),dt*.7)}
        {const bc=sim.beacon;if(bc&&bc.kind==='trail'){const dx=bc.x-a.x,dy=bc.y-a.y;if(hypLT(dx,dy,26*sim.SC)&&hypGT(dx,dy,1.5))turnTo(a,datan2(bc.y-a.y,bc.x-a.x),dt*(sc?1.1:.6))}}   // v1.7: the Keeper's explore marker
        if(!tryFood(a))tryAphid(a);
      }
      break;
    }
    case 'soldier':{
      sp=4.2;
      near.start(a.x,a.y,1e9);for(const z of sim.fights){if(sim.simT-z.t>8)continue;near.try(z,z.x,z.y)}const f=near.best;
      a.rally=!!(f&&near.d()<22*sim.SC&&a.energy>.25);
      if(a.rally){turnTo(a,datan2(f.y-a.y,f.x-a.x),dt*2.5);a.ang+=(rnd()-.5)*.15;sp=5.6;a.timer=Math.min(a.timer,40);break} // rally to the fight
      {const bc=sim.beacon;if(bc&&bc.kind==='rally'&&a.energy>.25){   // v1.7: the Keeper's rally banner: converge, then hold the ground round it
        const bdx=bc.x-a.x,bdy=bc.y-a.y,to=datan2(bc.y-a.y,bc.x-a.x);a.timer=Math.min(a.timer,40);
        if(hypGT(bdx,bdy,4)){turnTo(a,to,dt*2.5);a.ang+=(rnd()-.5)*.15;sp=5.4}else{a.ang+=(rnd()-.5)*.6;if(hypGT(bdx,bdy,2.5))turnTo(a,to,dt*1.5);sp=3}
        break}}
      if(a.timer>70*sim.SC||a.energy<.35){homeward=true;turnTo(a,toN,dt*1.5);break}
      const m=Math.max(sense(sim.alarm,a,-.55,0),sense(sim.alarm,a,0,0),sense(sim.alarm,a,.55,0));
      if(m>.03){steer(a,sim.alarm,.25);sp=5.5}else a.ang+=(rnd()-.5)*.2;
      a.guardP=null;   // every third soldier guards the nearest aphid pasture
      if(a.id%3===0&&sim.pastures.length)a.guardP=guardPasture();
      {const ax=a.guardP?a.guardP.x:sim.ex+.5,ay=a.guardP?a.guardP.y:sim.ey+.5;if(hypGT(ax-a.x,ay-a.y,a.guardP?5:13*sim.SC)&&m<.03)turnTo(a,datan2(ay-a.y,ax-a.x),dt*.8)}
      break;
    }
    case 'alate':
      if(a.st==='fly'){a.fz=(a.fz||0)+dt;a.x+=dcos(a.ang)*7*dt;a.y+=dsin(a.ang)*7*dt-dt*2.5;if(a.fz>3||a.x<-4||a.y<-4||a.x>sim.W+4||a.y>sim.H+4)a.flown=true;return}
      if(hypGT(dxn,dyn,3.5))turnTo(a,toN,dt*2);else a.ang+=(rnd()-.5)*.5;
      moveS(a,1.4,dt);return;
    case 'excavator':
      if(a.carry===2){turnTo(a,toN+PI,dt*.8);a.ang+=(rnd()-.5)*.2;if(hypGE(dxn,dyn,a.dumpR)){if(!sim.rock[i]){sim.mound[i]+=1;sim.col.mound++}a.carry=0;hooks.audio.play('drop',{x:a.x,y:a.y,L:'S'})}}
      else{homeward=true;turnTo(a,toN,dt*2)}
      break;
    default:homeward=true;turnTo(a,toN,dt*2);
  }
  if(homeward&&hypLT(dxn,dyn,1.4)){if(!sim.col.plugged){toUnder(a);return}a.ang=toN+PI*.6}
  moveS(a,sp,dt);
}
export function die(k){
  const a=sim.ants[k];sim.ants.splice(k,1);a.dead=true;sim.col.deaths++;hooks.audio.play('death',{x:a.x,y:a.y,L:a.L});
  if(sim.col.feeder===a.id)sim.col.feeder=0;
  if(a.item){if(a.carry===3){a.item.carried=false;a.item.x=a.cx;a.item.y=a.cy;a.item.ch=sim.cham[a.cy*sim.W+a.cx]}sim.dirty=true}
  if(a.L==='U'){
    const ci=a.cy*sim.W+a.cx;
    if(sim.cham[ci]===CMI)sim.col.midden++;else sim.corpses.push({x:a.cx,y:a.cy,t:sim.simT});
    if(a.carry===4)sim.corpses.push({x:a.cx,y:a.cy,t:sim.simT});
    sim.dirty=true;
  }else{sim.sdec.push({x:a.x,y:a.y,t:30});if(a.carry===1){const j=(a.y|0)*sim.W+(a.x|0);sim.fAmt[j]+=1;sim.fQ[j]=KQ[a.ck]||1;if(sim.fQ[j]===4)sim.col.leafCells++}}
}
