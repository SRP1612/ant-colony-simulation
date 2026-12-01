/* Aphid pastures, the wandering beetle and earthworms. */
import {G,SEAS} from '../config.js';
import {turnTo} from './ants.js';
import {recordFight} from './combat.js';
import {burstAlarm} from './fields.js';
import {hooks} from './hooks.js';
import {BIO,logEvent,popB,sim} from './state.js';
import {clamp,datan2,dcos,dsin,PI,TAU} from '../util/math.js';
import {rnd} from '../util/rng.js';
import {adjAir,nearAir} from '../world/terrain.js';
/* ---- aphid pastures ---- */
function addAphid(p,x,y){x=clamp(x,1,sim.W-2);y=clamp(y,1,sim.H-2);if(sim.rock[(y|0)*sim.W+(x|0)])return;sim.aphids.push({x,y,hd:rnd()*2,p,dead:false})}
export function spawnPasture(){
  for(let t=0;t<40;t++){
    const x=3+rnd()*(sim.W-6),y=3+rnd()*(sim.H-6),i=(y|0)*sim.W+(x|0);
    if(sim.tA[i]<.56||sim.rock[i]||Math.hypot(x-sim.ex,y-sim.ey)<9||Math.hypot(x-sim.rival.x,y-sim.rival.y)<7)continue;
    const p={x,y,n:0,ready:0};sim.pastures.push(p);
    for(let s=0,n=4+((rnd()*4)|0);s<n;s++)addAphid(p,x+(rnd()-.5)*3,y+(rnd()-.5)*3);
    return true;
  }
  return false;
}
export function aphidTick(dt){
  const spA=SEAS[sim.col.season].aphid*BIO().aphid,cap=Math.round(70*sim.SC*sim.SC*Math.max(.3,BIO().aphid));
  for(const p of sim.pastures){p.n=0;p.ready=0}
  for(let k=sim.aphids.length-1;k>=0;k--){
    const ap=sim.aphids[k];
    if((sim.col.rain>.6&&rnd()<dt*.03*sim.col.rain)||(sim.col.season==='Winter'&&rnd()<dt*.012)){ap.dead=true;sim.aphids.splice(k,1);continue}
    ap.hd=Math.min(3,ap.hd+dt*.07*Math.max(.2,spA));
    if(rnd()<dt*.05){ap.x=clamp(ap.x+(rnd()-.5)*.6,1,sim.W-2);ap.y=clamp(ap.y+(rnd()-.5)*.6,1,sim.H-2)}
    if(spA>0&&sim.aphids.length<cap&&rnd()<dt*.006*spA)addAphid(ap.p,ap.x+(rnd()-.5)*2,ap.y+(rnd()-.5)*2);
    ap.p.n++;if(ap.hd>=1)ap.p.ready++;
  }
  for(let k=sim.pastures.length-1;k>=0;k--)if(!sim.pastures[k].n)sim.pastures.splice(k,1);
  if(spA>.4&&sim.pastures.length<Math.round(2*sim.SC*sim.SC)+1&&rnd()<dt*.01*spA)spawnPasture();
  if(sim.tickN%5===0){sim.aphidAt.fill(-1);for(let i=0;i<sim.aphids.length;i++){const ap=sim.aphids[i];sim.aphidAt[(ap.y|0)*sim.W+(ap.x|0)]=i}}
}
/* ---- wandering forest beetle: too tough for one ant, broken into meat by a swarm ---- */
/* a beetle wanders in from a map edge, or at (x, y) (v1.7 Sandbox Lab) */
export function spawnBeetle(x,y){
  if(x==null){const side=(rnd()*4)|0;x=side===0?2:side===1?sim.W-3:3+rnd()*(sim.W-6);y=side===2?2:side===3?sim.H-3:3+rnd()*(sim.H-6)}
  const b={kind:'beetle',role:'beetle',caste:'beetle',id:sim.nid++,x,y,ang:datan2(sim.H/2-y,sim.W/2-x)+(rnd()-.5),hp:24,maxhp:24,L:'S',timer:0,dead:false,engaged:false,age:0,energy:1,carry:0};
  sim.beetles.push(b);logEvent(`A ${BIO().short.toLowerCase()} beetle wandered in`);return b;
}
/* v1.7.1: each beetle's attackers (ants whose target it is), in sim.ants order, from one pass over the ants per tick
   instead of a count and a filter (an allocation) over every ant for each beetle. Nothing in beetleTick changes a
   target or the ant list, so the lists are exactly what the per-beetle scans saw. Scratch, reused from tick to tick. */
const bAtt=[],bAttN=[];
function beetleAttackers(){
  const n=sim.beetles.length,B=sim.beetles;
  while(bAtt.length<n){bAtt.push([]);bAttN.push(0)}
  for(let j=0;j<bAtt.length;j++){const l=bAtt[j];for(let q=0;q<bAttN[j];q++)l[q]=null;bAttN[j]=0}   // no stale links to dead ants
  if(!n)return;
  for(const a of sim.ants){const t=a.target;if(!t||t.kind!=='beetle')continue;
    for(let j=0;j<n;j++)if(B[j]===t){bAtt[j][bAttN[j]++]=a;break}}
}
export function beetleTick(dt){
  if(sim.beetles.length<Math.round(popB())&&sim.col.season!=='Winter'&&rnd()<dt*.004*Math.sqrt(sim.SC)*BIO().beetle)spawnBeetle();
  beetleAttackers();
  for(let k=sim.beetles.length-1;k>=0;k--){
    const b=sim.beetles[k];b.timer+=dt;b.age+=dt;
    if(b.hp<=0){
      b.dead=true;sim.beetles.splice(k,1);sim.col.beetles++;
      for(let s=0;s<9;s++){const a=rnd()*TAU,d=rnd()*2,j=Math.round(b.y+dsin(a)*d)*sim.W+Math.round(b.x+dcos(a)*d);if(j>0&&j<sim.N&&!sim.rock[j]){sim.fAmt[j]=Math.min(14,sim.fAmt[j]+6);sim.fQ[j]=3}}
      hooks.audio.play('victory',{x:b.x,y:b.y,L:'S',alt:'beetle'});hooks.toast('Beetle defeated: meat for the colony');logEvent('Beetle defeated (+meat)');continue;
    }
    const vs=bAtt[k],att=bAttN[k];   // (k: beetles after this one only ever leave the list, so indices up to k still match)
    b.hp=Math.min(b.maxhp,b.hp+dt*.9);
    if(att){
      if(rnd()<dt*1.1){const v=vs[(rnd()*att)|0];if(v)v.hp-=.9;if(rnd()<.4)hooks.audio.play('beetle',{x:b.x,y:b.y,L:'S'})}
      if(rnd()<dt*2){burstAlarm(b.x,b.y,2,1.2);recordFight(b.x,b.y)}
    }else b.engaged=false;
    const leaving=b.timer>150;
    if(leaving){const ex2=b.x<sim.W/2?-5:sim.W+5;turnTo(b,datan2(0,ex2-b.x),dt*.4)}else b.ang+=(rnd()-.5)*.15;
    const sp=att?.45:1.6,nx=b.x+dcos(b.ang)*sp*dt,ny=b.y+dsin(b.ang)*sp*dt;
    if(nx<1||ny<1||nx>=sim.W-1||ny>=sim.H-1){if(leaving){b.dead=true;sim.beetles.splice(k,1);continue}b.ang+=PI*.5+rnd()*PI}
    else if(sim.rock[(ny|0)*sim.W+(nx|0)])b.ang+=PI*.5+rnd()*PI;else{b.x=nx;b.y=ny}
  }
}
/* an earthworm somewhere in the deep loam and clay, away from any tunnel; null if none of `tries` spots fit */
export function spawnWorm(tries){
  for(let t=0;t<tries;t++){const x=3+rnd()*(sim.W-6),y=G+(sim.H-G)*(.3+rnd()*.55),i=(y|0)*sim.W+(x|0);if(sim.soil[i]>=2&&sim.soil[i]<=4&&!adjAir(i)){const w={kind:'worm',id:sim.nid++,x,y,ang:rnd()*TAU,hp:9,maxhp:9,exposed:false,expT:0,flee:0,L:'U',t:0};sim.worms.push(w);sim.col.wormsSeen++;return w}}
  return null;
}
export function wormTick(dt){
  if(sim.worms.length<Math.round((sim.SC>1.6?2:1)*popB())&&sim.col.season!=='Winter'&&rnd()<dt*.006*BIO().worm*Math.sqrt(sim.SC))spawnWorm(20);
  sim.wormE=null;
  for(let k=sim.worms.length-1;k>=0;k--){
    const w=sim.worms[k];w.t+=dt;
    if(w.hp<=0){const j=nearAir((w.y|0)*sim.W+(w.x|0));if(j>=0)sim.uFood.push({x:j%sim.W,y:(j/sim.W)|0,k:'meat',amt:8});sim.col.worms++;sim.worms.splice(k,1);w.dead=true;sim.dirty=true;
      hooks.audio.play('victory',{x:w.x,y:w.y,L:'U',alt:'worm'});hooks.toast('Earthworm overpowered: meat for the colony');logEvent('Earthworm overpowered: meat for the colony');continue}
    if(w.exposed){
      w.expT+=dt;w.hp=Math.min(w.maxhp,w.hp+dt*.04);
      if(w.expT>70){w.exposed=false;w.flee=14;w.ang=PI/2+(rnd()-.5);sim.dirty=true;logEvent('The earthworm wriggled back into the soil')}
      else{sim.wormE=sim.wormE||w;w.ang+=(rnd()-.5)*dt*3;continue}
    }
    if(w.flee>0)w.flee-=dt;
    w.ang+=(rnd()-.5)*dt*1.2;
    const sp=.5*dt,nx=w.x+dcos(w.ang)*sp,ny=w.y+dsin(w.ang)*sp,j=(ny|0)*sim.W+(nx|0);
    if(nx<2||nx>sim.W-3||ny<G+(sim.H-G)*.22||ny>sim.H-3){w.ang+=PI*.6;continue}
    if(sim.soil[j]===0&&w.flee>0){w.ang+=PI*.5;continue}
    w.x=nx;w.y=ny;
    if(!(w.flee>0)&&(sim.soil[j]===0||adjAir(j))){w.exposed=true;w.expT=0;sim.wormE=sim.wormE||w;sim.dirty=true;
      hooks.audio.play('worm',{x:w.x,y:w.y,L:'U'});hooks.buzz(25);hooks.toast('An earthworm broke into the tunnels!');logEvent('An earthworm broke into the tunnels: workers are swarming it');continue}
    if(w.t>420){sim.worms.splice(k,1)}
  }
}
