/* The rival colony: its ants, raids on your nest, your raids on theirs, defeat and refounding. */
import {CORNER_NAMES,CORNERS,S,SEAS,YEAR} from '../config.js';
import {moveS,sense,steer,tendStep,tryAphid,tryFood,turnTo} from './ants.js';
import {fight,recordFight} from './combat.js';
import {hypGT,hypLT} from './grid.js';
import {burstAlarm,scented} from './fields.js';
import {hooks} from './hooks.js';
import {logEvent,popB,sim,SPC} from './state.js';
import {clamp,datan2,dexp,PI,TAU} from '../util/math.js';
import {clearPropsNear} from '../world/props.js';
import {rnd} from '../util/rng.js';
/* ===================== v1.5 rival-scale: the rival on big maps =====================
   v1.4 grew the player's colony on XL/XXL (popB 1.5 / 2) but not the rival's economy: its foragers cover the same few
   cells on a map 4-9x larger, every 3 food became an ant at once so its stores (and so its morale) never rose, it never
   raided, and a 50-90 strong raid column wiped it out in a few minutes. Every lever below is multiplied by s = popB()-1,
   which is exactly 0 on Small, Medium and Large (and 0.5 on XL, 1 on XXL), so those maps play exactly as before.
   - cap      the rival colony can grow to cap x (1 + cap*s)
   - forage   its territory feeds it: food per second = forage*s*SC x the season's food x its morale, plus each forager's haul x (1 + haul*s)
   - reserve  it keeps reserve*2s food back before growing, so stores and morale can rise and it can raid
   - raid     raid columns are (1 + raid*s) larger and each raider steals 1.5 x popB
   - grace    no rival raid before grace x the first year (a young colony would not recover)
   - vs       a raid column is at most vs x your colony (at least 12)
   - (always) raids need popB x the old gap between them and are 1/popB as likely: long marches, big columns
   - loot     a raid carries off at most loot x the food in your granary when it set out (it can't empty a store before winter)
   - counter  while your raid column is out (your soldiers away), a raid is counter x as likely and needs a shorter gap
   - front    at its crater only front*popB of your raiders can fight at once; the rest wait their turn
   - guard    your raiders at the crater take (1 + R.pop / (guard x raiders there)) x the damage: a big colony bites back
   - defend   up to defend*popB defenders pour out of the crater (6 before)
   - econ     cap, forage, haul and reserve (the economy), front and guard are x (econ - Rival aggression)/.6, within 0..1.2: 1 at the Balanced 30%,
              .17 at the Turf War 80% (a warlike rival spends on war, not growth: near the v1.4 economy), 1.2 at 18% or less
   - out      only 1/popB^out of the share it used to send out forages on the surface
   - refound  a refounded rival starts at refound x its cap, after peace x the old 300 s of peace */
export const RIVAL={cap:.5,forage:.08,haul:1,reserve:8,raid:.5,counter:6,front:8,guard:4,defend:9,refound:.25,peace:.7,out:1,grace:.4,vs:.2,loot:.35,econ:.9};
const bigS=()=>popB()-1;
const econ=()=>clamp((RIVAL.econ-S.aggr/100)/.6,0,1.2);   // 1 at the Balanced 30%, .17 at the Turf War 80%
export const rivalCap=()=>Math.round(sim.rival.cap*(1+RIVAL.cap*bigS()*econ()));
let atCrater=0;   // your raiders fighting at the rival crater, counted afresh every tick (never carried between ticks)
export function rivalDefaults(){return{morale:.7,raids:0,lastRaid:-999,raidQ:0,raidQT:0,raidOn:null,defeated:false,peaceT:0,defeats:0,corner:1}}
/* ---- rival colony: surface-only agents with their own pheromones ---- */
function updR(r,dt){
  if(r.held>0){r.held-=dt;return false}   // v1.3: sliding into an antlion pit
  if(r.target&&fight(r,dt))return false;
  if(tendStep(r,dt))return false;
  r.timer+=dt;r.age+=dt;
  const R=sim.rival,dxn=R.x+.5-r.x,dyn=R.y+.5-r.y,toN=datan2(dyn,dxn),i=(r.y|0)*sim.W+(r.x|0),ag=S.aggr/100;
  let goHome=sim.col.rain>.45||r.age>150*sim.SC,sp=r.caste==='major'?4.2:4.8;
  if(r.raid){   // a raid column marches on your entrance to steal from the granary
    if(sim.simT-r.raid>70||sim.col.rain>.45)r.raid=0;
    else{
      const dx=sim.ex+.5-r.x,dy=sim.ey+.5-r.y;scented(i);sim.rFood[i]=Math.min(6,sim.rFood[i]+dt*2.5);
      if(hypGT(dx,dy,1.8)){turnTo(r,datan2(dy,dx),dt*2.2);r.ang+=(rnd()-.5)*.15;moveS(r,r.caste==='major'?4.4:5,dt);return false}
      const take=1.5*popB(),room=!R.raidOn||R.raidOn.cap==null||R.raidOn.stole+take<=R.raidOn.cap;if(r.caste!=='major'&&!sim.col.plugged&&sim.col.food>=take&&room){sim.col.food-=take;sim.col.stolen+=take;if(R.raidOn)R.raidOn.stole+=take;r.carry=1;r.cq=take;r.fs=1.2;r.timer=0;r.raid=0;r.ang+=PI;hooks.audio.play('pick',{x:r.x,y:r.y,L:'S'});burstAlarm(sim.ex,sim.ey,3,1.5);return false}
      r.ang+=(rnd()-.5)*1.2;if(rnd()<dt)burstAlarm(r.x,r.y,2,1);moveS(r,1.6,dt);return false;
    }
  }
  if(r.caste==='major'){
    if(r.timer>80*sim.SC)goHome=true;
    if(goHome)turnTo(r,toN,dt*1.5);
    else{
      const m=Math.max(sense(sim.rAlarm,r,-.55,0),sense(sim.rAlarm,r,0,0),sense(sim.rAlarm,r,.55,0));
      if(m>.03){steer(r,sim.rAlarm,.25);sp=5.5}
      else{
        r.ang+=(rnd()-.5)*.2;const rp=r.raidP&&r.raidP.n>0?r.raidP:null;
        if(rp){turnTo(r,datan2(rp.y-r.y,rp.x-r.x),dt*.9);
          if(hypLT(rp.x-r.x,rp.y-r.y,2.5)&&rnd()<dt*ag*.6){const ap=sim.aphids.find(q=>q.p===rp&&Math.abs(q.x-r.x)<2&&Math.abs(q.y-r.y)<2);if(ap){ap.dead=true;sim.aphids.splice(sim.aphids.indexOf(ap),1)}}}
        else if(ag>.5)turnTo(r,datan2(sim.ey-r.y,sim.ex-r.x),dt*(ag-.5)*1.2);else if(hypGT(dxn,dyn,14*sim.SC))turnTo(r,toN,dt*.8);
      }
    }
  }else if(r.carry===1){goHome=true;scented(i);sim.rFood[i]=Math.min(6,sim.rFood[i]+dt*4*r.fs*r.cq);r.fs*=dexp(-dt*.04);steer(r,sim.rHome,.1);turnTo(r,toN,dt*(.4+r.timer*.03/sim.SC));r.ang+=(rnd()-.5)*.12}
  else if(goHome||r.timer>85*sim.SC){goHome=true;steer(r,sim.rHome,.1);turnTo(r,toN,dt*1.2)}
  else{
    scented(i);sim.rHome[i]=Math.min(5,sim.rHome[i]+dt*2.5*r.hs);r.hs*=dexp(-dt*.05/sim.SC);
    if(sim.rAlarm[i]>.15)steer(r,sim.rAlarm,-.25);
    if(sim.alarm[i]>.3&&ag<.5)steer(r,sim.alarm,-.25);
    steer(r,sim.rFood,.12);r.ang+=(rnd()-.5)*.2;if(!tryFood(r))tryAphid(r);
  }
  if(goHome&&hypLT(dxn,dyn,1.4)){R.food+=r.carry===1?r.cq*(1+RIVAL.haul*bigS()*econ()):0;r.home=true;return true}
  moveS(r,sp,dt);return false;
}
export function rivalTick(dt){
  const R=sim.rival,ag=S.aggr/100;
  atCrater=0;if(sim.col.raid&&bigS()>0)for(const a of sim.ants)if(a.raid&&a.L==='S'&&a.caste==='major'&&Math.abs(a.x-R.x-.5)<2.2&&Math.abs(a.y-R.y-.5)<2.2)atCrater++;
  if(R.pop>0&&!R.defeated){
    R.morale=clamp(R.morale+dt*(R.food>8?.004:-.003),.05,1);
    R.food-=dt*R.pop*.0012;if(R.food<0){R.food=0;if(rnd()<dt*.02)R.pop--}
    const s=bigS();if(s>0)R.food+=dt*RIVAL.forage*s*sim.SC*SEAS[sim.col.season].food*R.morale*econ();   // v1.5: big maps, the territory's yield (a beaten colony forages less)
    if(R.food>=3+RIVAL.reserve*s*2*econ()&&R.pop<rivalCap()&&R.morale>.3){R.pop++;R.food-=3}
    R.food=Math.min(R.food,30*sim.SC*popB());   // the rival granary is small: stores can't outrun losses
    const want=Math.min(R.pop,Math.round(R.pop*(sim.col.season==='Winter'?.15:.6)/popB()**RIVAL.out)+2);   // v1.5: big maps, fewer of a bigger colony forage (it lives off its territory), so it doesn't strip the map
    if((R.spawnT-=dt)<=0&&sim.rivals.length<want&&sim.col.rain<.4){
      R.spawnT=1.1+rnd();const maj=rnd()<.1+ag*.2;
      sim.rivals.push({raidP:maj&&sim.pastures.length&&rnd()<ag?sim.pastures[(rnd()*sim.pastures.length)|0]:null,id:sim.nid++,rival:true,role:maj?'rival_soldier':'rival_worker',caste:maj?'major':'minor',L:'S',x:R.x+.5+(rnd()-.5),y:R.y+.5+(rnd()-.5),ang:rnd()*TAU,carry:0,cq:1,fs:0,hs:1,timer:0,age:0,hp:maj?2.2:1,target:null,panic:0,mv:0});
    }
    /* coordinated rival raid on your nest */
    const away=s>0&&!!sim.col.raid;   // v1.5: big maps, your soldiers are off raiding: the rival strikes back
    if(!R.raidOn&&R.pop>=12*sim.SC&&R.morale>.5&&R.food>6&&ag>=.25&&sim.col.season!=='Winter'&&sim.col.rain<.3&&sim.simT-R.lastRaid>(away?150:Math.max(150,420-ag*300)*popB())&&(s===0||sim.simT>YEAR*RIVAL.grace)&&rnd()<dt*.012*ag*(away?RIVAL.counter:1)/popB()){
      let n=Math.min(Math.round(R.pop*.35),Math.round((6+6*sim.SC)*popB()*(1+RIVAL.raid*s)));
      if(s>0)n=Math.min(n,Math.max(12,Math.round(sim.ants.length*RIVAL.vs)));   /* v1.5: a raid in proportion to the colony it hits */R.raidQ=n;R.raidOn={n,lost:0,stole:0,t0:sim.simT};if(s>0)R.raidOn.cap=Math.max(6,sim.col.food*RIVAL.loot);R.raids++;R.lastRaid=sim.simT;
      logEvent(`Rival raid! ${n} rivals are marching on your nest`);hooks.audio.play('raid');hooks.buzz(35);
    }
    if(R.raidQ>0&&(R.raidQT-=dt)<=0){R.raidQT=.35;R.raidQ--;const maj=rnd()<.45;
      sim.rivals.push({raidP:null,raid:sim.simT,id:sim.nid++,rival:true,role:maj?'rival_soldier':'rival_worker',caste:maj?'major':'minor',L:'S',x:R.x+.5+(rnd()-.5),y:R.y+.5+(rnd()-.5),ang:datan2(sim.ey-R.y,sim.ex-R.x),carry:0,cq:1,fs:0,hs:1,timer:0,age:0,hp:maj?2.4:1.1,target:null,panic:0,mv:0})}
    /* defenders pour out when your raiders reach the crater */
    if(sim.col.raid&&R.pop>2&&rnd()<dt*.9){let at=null;for(const a of sim.ants)if(a.raid&&a.L==='S'&&hypLT(a.x-R.x,a.y-R.y,4)){at=a;break}
      if(at&&sim.rivals.filter(r=>Math.hypot(r.x-R.x,r.y-R.y)<5).length<(s>0?Math.round(RIVAL.defend*popB()):6))sim.rivals.push({raidP:null,id:sim.nid++,rival:true,role:'rival_soldier',caste:'major',L:'S',x:R.x+.5,y:R.y+.5,ang:rnd()*TAU,carry:0,cq:1,fs:0,hs:1,timer:0,age:0,hp:2.2,target:at,panic:0,mv:0})}
  }else if(R.pop<=0&&!R.defeated)rivalDefeated();
  else if(R.defeated&&(R.peaceT-=dt)<=0&&!sim.rivals.length)refoundRival();
  if(R.raidOn&&R.raidQ<=0&&!sim.rivals.some(r=>r.raid)){const o=R.raidOn;R.raidOn=null;
    logEvent(o.stole>0?`Rival raid over: they stole ${o.stole.toFixed(0)} food and lost ${o.lost}`:`Rival raid repelled: ${o.lost} raiders lost, nothing stolen`)}
  for(let k=sim.rivals.length-1;k>=0;k--){
    const r=sim.rivals[k];if(r.panic>0)r.panic-=dt;
    if(r.hp<=0){r.dead=true;sim.rivals.splice(k,1);R.pop=Math.max(0,R.pop-1);R.lostR++;R.morale=Math.max(.05,R.morale-(r.raid?.015:.008));if(r.raid&&R.raidOn)R.raidOn.lost++;if(!R.pop&&!R.defeated)rivalDefeated();sim.sdec.push({x:r.x,y:r.y,t:30});hooks.audio.play('death',{x:r.x,y:r.y,L:'S'});continue}
    if(updR(r,dt))sim.rivals.splice(k,1);
  }
}
export function rivalDefeated(){
  const R=sim.rival;R.defeated=true;R.pop=0;R.peaceT=bigS()>0?Math.round(300*RIVAL.peace):300;R.defeats++;R.raidQ=0;
  for(const r of sim.rivals)r.raid=0;for(const a of sim.ants)a.raid=0;
  logEvent('Rival colony defeated! Their crater collapsed. Peace for a while');hooks.toast('The rival colony is defeated: their crater has collapsed');hooks.audio.play('collapse',{x:R.x,y:R.y,L:'S'});hooks.audio.play('victory',{delay:.35});hooks.buzz(40);
}
export function refoundRival(){
  const R=sim.rival,opts=[0,1,2,3].filter(c=>c!==R.corner),c=opts[(rnd()*opts.length)|0];
  R.corner=c;R.x=Math.round(sim.W*CORNERS[c][0]);R.y=Math.round(sim.H*CORNERS[c][1]);
  clearPropsNear(R.x,R.y,4);   // v1.4: generation keeps every nest site clear already; this is the safety net
  for(let y=R.y-3;y<=R.y+3;y++)for(let x=R.x-3;x<=R.x+3;x++)if(x>0&&y>0&&x<sim.W-1&&y<sim.H-1)sim.rock[y*sim.W+x]=0;
  sim.rHome.fill(0);sim.rFood.fill(0);sim.rAlarm.fill(0);
  R.pop=bigS()>0?Math.round(rivalCap()*RIVAL.refound):Math.round(6*sim.SC*popB());R.food=10;R.morale=.6;R.defeated=false;R.refounds++;R.lastRaid=sim.simT;R.spawnT=3;
  logEvent(`A new rival queen founded a nest on the ${CORNER_NAMES[c]} edge`);hooks.toast(`A new rival colony has appeared in the ${CORNER_NAMES[c]}`);
}
/* your own raid column: soldiers fight at the rival crater, foragers carry off its stores */
export function launchRaid(){
  if(sim.rival.defeated||sim.rival.pop<=0||sim.col.raid)return false;
  const sold=sim.ants.filter(a=>a.role==='soldier'&&a.energy>.5&&!a.target),fr=sim.ants.filter(a=>a.role==='forager'&&!a.carry&&a.energy>.5);
  const ns=Math.max(4,Math.round(sold.length*.6)),nf=Math.min(Math.round(8*sim.SC*popB()),Math.round(fr.length*.2));
  sold.slice(0,ns).forEach(a=>{a.raid=sim.simT;a.rest=0});fr.slice(0,nf).forEach(a=>{a.raid=sim.simT;a.rest=0});
  sim.col.raid={n:Math.min(ns,sold.length)+nf,kills:0,loot:0,t0:sim.simT};sim.col.raidsOut++;sim.col.lastRaid=sim.simT;
  logEvent(`Your colony marched on the rival nest: ${Math.min(ns,sold.length)} soldiers and ${nf} foragers`);hooks.toast('Raid! Your column is marching on the rival nest');hooks.audio.play('raid');hooks.buzz(35);
}
export function raidS(a,dt){
  const R=sim.rival;
  if(!sim.col.raid||R.defeated||R.pop<=0||sim.simT-a.raid>75||a.energy<.25||sim.col.rain>.45){a.raid=0;a.st='home';return false}
  const dx=R.x+.5-a.x,dy=R.y+.5-a.y,i=(a.y|0)*sim.W+(a.x|0);
  scented(i);sim.home[i]=Math.min(5,sim.home[i]+dt*2);   // the raid trail leads back home
  if(hypGT(dx,dy,2.2)){turnTo(a,datan2(dy,dx),dt*2.2);a.ang+=(rnd()-.5)*.15;moveS(a,a.caste==='major'?4.6:5,dt);return true}
  a.ang+=(rnd()-.5)*.8;
  if(a.caste==='major'){
    const s=bigS(),e=Math.min(1,econ()),front=s>0&&atCrater>0?1-(1-Math.min(1,RIVAL.front*popB()/atCrater))*e:1;   // v1.5: big maps, only so many fit round the crater
    if(rnd()<dt*.2*SPC().dmg*front){R.pop=Math.max(0,R.pop-1);R.lostR++;R.morale=Math.max(.05,R.morale-.02);sim.col.raid.kills++;sim.col.raidKills++;sim.sdec.push({x:R.x+.5+(rnd()-.5)*2.5,y:R.y+.5+(rnd()-.5)*2.5,t:30});hooks.audio.play('skirmish',{x:R.x,y:R.y,L:'S'});if(rnd()<.5)recordFight(R.x,R.y);if(R.pop<=0)rivalDefeated()}
    a.hp-=dt*.025*(.5+R.morale)*(s>0?1+e*R.pop/(RIVAL.guard*Math.max(1,atCrater)):1);
  }else if(R.food>=1.5){R.food-=1.5;R.morale=Math.max(.05,R.morale-.01);sim.col.loot+=1.5;sim.col.raid.loot+=1.5;a.carry=1;a.cq=1.5;a.ck='seed';a.fs=1.2;a.timer=0;a.raid=0;a.ang+=PI;hooks.audio.play('pick',{x:a.x,y:a.y,L:'S'})}
  else{a.raid=0;a.st='home'}
  return true;
}
