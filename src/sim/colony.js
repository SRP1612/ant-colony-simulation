/* Colony setup (init) and the fixed-step tick: seasons, weather, brood, roles, and every system in order. */
import {fmtDeg} from '../util/units.js';
import {BIOMES,CBD,CBS,CGR,CQ,G,MAPS,PRESETS,S,SEAS,SEASONS,SPECIES,YEAR} from '../config.js';
import {brainU,die,mkAnt,uMove,updS} from './ants.js';
import {encounters} from './combat.js';
import {aphidTick,beetleTick,spawnPasture,wormTick} from './creatures.js';
import {assignRole,findWiden,lureDig,neededRole,planDig,setRole,stability} from './dig.js';
import {resetGrid} from './grid.js';
import {buildFields,burstAlarm,capOf,midCap,nurseries,pher,waterStep} from './fields.js';
import {goalsTick} from './goals.js';
import {hooks} from './hooks.js';
import {contentInit,predatorTick} from './predators.js';
import {launchRaid,rivalDefaults,rivalTick} from './rival.js';
import {beaconTick,repleteTick,sproutTick} from './species.js';
import {BIO,logEvent,popB,sim,SPC} from './state.js';
import {clamp,dcos,dexp,dsin,mix,PI,TAU} from '../util/math.js';
import {freshSeed,rnd,seedRnd} from '../util/rng.js';
import {genSurface,genUnder,growRoot,pickCell,spawnFood,spawnLeaf} from '../world/terrain.js';
import {propTick,rebuildProps,shadeAt} from '../world/props.js';
export function colDefaults(){return{species:'harvester',biome:'forest',leaf:0,leafIn:0,garden:1,gardenMade:0,wither:false,leafCells:0,soilM:.3,
  roots:0,rootTips:[],rootT:2,honeyT:20,stabT:3,collapses:0,worms:0,wormT:30,wormsSeen:0,raidT:200,lastRaid:-999,raidsOut:0,raid:null,loot:0,raidKills:0,stolen:0,heat:false,heatLogged:false,
  /* v1.3 predators */spiders:0,spidersDriven:0,spidersSeen:0,spiderKills:0,spiderCD:60,pitCatches:0,pitEscapes:0,pitsFilled:0,webbed:0,
  /* v1.5 underground */ugv:0,ugOld:0,fossils:0,grubs:0,
  /* v1.7 */sandbox:false,repleteFood:0,repletesMade:0,repletesSpent:0,repletesBurst:0,repleteT:2,repleteDraw:false,sproutT:1,sproutsMade:0,sproutsCleared:0,sproutFlood:0}}
/* v1.4: on big maps the queen lays faster while food is stored (up to popB^3: 3.4x on XL, 8x on XXL), so a hungry
   colony isn't outrun by its own brood; exactly 1 on Small, Medium and Large */
const layBoost=()=>{const B=popB();return B>1?1+(B**3-1)*clamp((sim.col.food-20)/(60*B),0,1):1};
export function init(pk,o={}){
  const PR=PRESETS[pk]||PRESETS.balanced;
  const sp=SPECIES[o.species]?o.species:sim.col&&SPECIES[sim.col.species]?sim.col.species:'harvester',bi=BIOMES[o.biome]?o.biome:sim.col&&BIOMES[sim.col.biome]?sim.col.biome:'forest';
  const seed=Number.isFinite(o.seed)?o.seed>>>0:freshSeed();seedRnd(seed);resetGrid();   // o.seed replays a colony exactly (golden-run test); else a fresh one
  hooks.look(sp,bi);
  const asp=o.aspect>0?o.aspect:hooks.aspect();   // o.aspect: tests fix the map shape
  sim.W=MAPS[S.map].w;sim.SC=sim.W/64;sim.H=clamp(Math.round(sim.W*asp),Math.round(sim.W*1.25),Math.round(sim.W*2.1));sim.N=sim.W*sim.H;sim.NB4=[1,-1,sim.W,-sim.W];
  sim.ex=sim.W>>1;sim.ey=Math.round(sim.H*.56);sim.entI=G*sim.W+sim.ex;
  sim.home=new Float32Array(sim.N);sim.food=new Float32Array(sim.N);sim.alarm=new Float32Array(sim.N);sim.rHome=new Float32Array(sim.N);sim.rFood=new Float32Array(sim.N);sim.rAlarm=new Float32Array(sim.N);sim.tmp=new Float32Array(sim.N);
  sim.rock=new Uint8Array(sim.N);sim.fAmt=new Float32Array(sim.N);sim.fQ=new Uint8Array(sim.N);sim.mound=new Float32Array(sim.N);
  sim.soil=new Uint8Array(sim.N);sim.cham=new Int16Array(sim.N).fill(-1);sim.water=new Float32Array(sim.N);sim.dprog=new Float32Array(sim.N);sim.tA=new Float32Array(sim.N);sim.tB=new Float32Array(sim.N);sim.tV=new Float32Array(sim.N);sim.uV=new Float32Array(sim.N);
  sim.origS=new Uint8Array(sim.N);sim.traffic=new Float32Array(sim.N);sim.aphidAt=new Int32Array(sim.N).fill(-1);sim.roots=new Uint8Array(sim.N);sim.aphids=[];sim.pastures=[];sim.beetles=[];sim.spots=[];sim.hist=[];sim.worms=[];sim.uFood=[];
  hooks.alloc();   // the page's terrain colour buffers
  sim.CH=[];sim.brood=[];sim.corpses=[];sim.ants=[];sim.rivals=[];sim.fights=[];sim.sdec=[];sim.fields={};sim.digPlan=[];sim.digT=-1;sim.digCh=-1;sim.dirty=true;sim.lastBuild=-9;sim.simT=0;sim.nid=1;sim.allocT=0;sim.tickN=0;
  sim.wormE=null;sim.glAcc=0;sim.repletes=[];sim.sprouts=[];sim.beacon=null;   // left over from the previous colony, they made a seeded colony depend on what ran before it
  sim.rival={x:Math.round(sim.W*.84),y:Math.max(5,Math.round(sim.H*.11)),pop:Math.round(22*sim.SC),cap:Math.round(34*sim.SC*popB()),food:15,spawnT:2,skirm:0,lostP:0,lostR:0,deadT:0,refounds:0,...rivalDefaults()};
  sim.col={food:Math.round(40*Math.sqrt(sim.SC)*popB()),foodIn:0,midden:2,disease:0,plugged:false,plugP:0,rain:0,shower:null,burst:0,wantPlug:false,temp:24,light:1,pref:CBS,
    tunnels:6,mound:0,lay:3,deaths:0,born:0,wet:0,dryT:0,uAnts:0,air:1,needDig:false,planCD:0,queen:null,floodT:0,feeder:0,feedT:0,fed:0,threat:false,
    preset:PRESETS[pk]?pk:'balanced',scenario:PR.name,popMark:50,outbreak:false,
    yearT:YEAR*(Number.isFinite(o.start)&&o.start>=0&&o.start<1?o.start:PR.start),season:'',protein:0,beetles:0,beetleEnc:0,alatesFlown:0,alatesMade:0,alatesWait:0,lastRainHi:-99,lastFlightT:-99,widened:0,widenT:8,
    trapped:0,bypasses:0,checkBypass:false,blocked:new Set(),digWiden:false,digBypass:false,honey:0,histT:0,roleT:10,handCarved:0,prefFull:false,
    ...colDefaults(),species:sp,biome:bi,seed};
  sim.props=[];sim.propGone=[];genSurface();rebuildProps();sim.propsDirty=true;genUnder();for(const h of sim.CH)h.locked=false;
  sim.col.queen=mkAnt('queen','queen',sim.CH[CQ].cx|0,sim.CH[CQ].cy|0,0);
  if(sim.soil[sim.col.queen.cy*sim.W+sim.col.queen.cx]!==0){const j=pickCell(CQ);sim.col.queen.cx=sim.col.queen.tx=j%sim.W;sim.col.queen.cy=sim.col.queen.ty=(j/sim.W)|0;sim.col.queen.x=sim.col.queen.cx+.5;sim.col.queen.y=sim.col.queen.cy+.5}
  const PB=popB();   // v1.4: 1 on S/M/L; a big map's founding colony is bigger and starts with more food in reach
  for(let k=0,n=Math.round(36*PB);k<n;k++){const c=[CGR,CBS,CQ,CBD][k%4],j=pickCell(c);mkAnt('forager','minor',j%sim.W,(j/sim.W)|0,rnd()*360)}
  for(let k=0,n=sp==='fire'?Math.max(PR.soldiers,7):PR.soldiers;k<n;k++){const j=pickCell(CGR);mkAnt('soldier','major',j%sim.W,(j/sim.W)|0,rnd()*300)}
  for(let k=0;k<15;k++){const st=k<5?0:k<11?1:2,c=st?CBS:CQ,j=pickCell(c);sim.brood.push({x:j%sim.W,y:(j/sim.W)|0,stage:st,t:rnd()*10,ch:c,carried:false,wet:0,starve:0})}
  for(let k=0;k<28;k++){const a=rnd()*TAU,d=2+rnd()*3,j=Math.round(sim.ey+dsin(a)*d)*sim.W+Math.round(sim.ex+dcos(a)*d);sim.mound[j]+=1;sim.col.mound++}
  for(let k=0,n=Math.round(5*sim.SC*sim.SC*PR.food);k<n;k++)spawnFood(k<(3+sim.SC*2)*PB); // a few patches within reach of the nest so big maps don't starve early
  for(let k=0,n=Math.round((2*sim.SC*sim.SC+1)*PR.pastures*Math.min(1.6,BIO().aphid+.3));k<n;k++)spawnPasture();
  for(let k=0,n=Math.round((sp==='leafcutter'?6:2)*sim.SC*sim.SC*Math.max(.5,BIO().leaf));k<n;k++)spawnLeaf(sp==='leafcutter'&&k<4+sim.SC*2);
  contentInit();   // v1.3: spiders, antlion pits, webs
  sim.events=[];sim.evDirty=true;
  sim.nurseIn=new Int16Array(sim.CH.length);allocate();buildFields();
  hooks.newColony();   // the page: close the inspector, new offscreen canvases, reset both cameras
}
/* ===================== colony-level systems ===================== */
function allocate(){
  const m=sim.ants.filter(a=>a.caste==='minor'),n=m.length;
  const nN=clamp(Math.ceil(sim.brood.length/3)+1,2,Math.ceil(n*.4));
  const nE=(sim.col.needDig||sim.col.wantPlug)?Math.max(2,Math.round(n*.15)):1;
  const nS=Math.max(1,Math.round(n*.08));
  m.sort((p,q)=>p.age-q.age);
  m.forEach((a,k)=>{const w=k<nN?'nurse':k<nN+nE?'excavator':k>=n-nS?'scout':'forager';if(a.role!==w&&!a.carry){a.role=w;a.item=null;a.task=0;if(sim.col.feeder===a.id)sim.col.feeder=0;if(a.L==='S')a.st='home'}});
}
/* chamber temperature: shallow chambers follow the surface, deep ones stay near 19°C; warm/cool spots nudge nearby chambers */
export function chT(c){
  const t=sim.col.temp,ch=sim.CH[c];if(!ch)return .5*t+10;
  const w=S.moist/100*1.5,d=clamp(((ch.cy-G)/(sim.H-G)-.2)/.4,0,1);
  let T=mix(.8*t+4,19+(t-20)*.22,d)-w;
  for(const sp of sim.spots){const dd=Math.hypot(sp.x-ch.cx,sp.y-ch.cy);if(dd<12)T+=sp.k*9*(1-dd/12)*Math.min(1,sp.t/10)}
  return T;
}
function weather(dt){
  const m=S.moist/100,B=BIO();
  if(sim.col.shower){sim.col.shower.t-=dt;if(sim.col.shower.t<=0)sim.col.shower=null}
  else if(rnd()<dt*(m*m*.02+.002)*SEAS[sim.col.season].rain*B.rain*(sim.col.season!=='Winter'&&sim.col.alatesWait?5:1)){
    sim.col.shower={t:(12+rnd()*26)*B.rainL,i:Math.min(1,(.3+m*.6)*(sim.col.season==='Spring'?.8:1)*B.rainI)};
    if(sim.col.biome==='jungle'&&sim.col.shower.i>.7)logEvent('A monsoon downpour rolls in');
  }
  sim.col.burst=Math.max(0,sim.col.burst-dt);
  const tgt=Math.max(sim.col.shower?sim.col.shower.i:0,sim.col.burst>0?1:0);
  sim.col.rain+=(tgt-sim.col.rain)*Math.min(1,dt*1.5);
  sim.col.wet+=(Math.max(sim.col.rain,m*.35)-sim.col.wet)*dt*.15;
  sim.col.soilM=clamp(m*B.wet+sim.col.wet*.25,0,1);   // how damp the soil is: drives chamber stability and the fungus garden
  sim.col.wantPlug=sim.col.rain>.45;
  if(sim.col.rain>.4)sim.col.lastRainHi=sim.simT;
  if(sim.col.wantPlug&&!sim.col.plugged){
    let n=0;for(const a of sim.ants)if(a.L==='U'&&a.role!=='queen'&&sim.fields.ent[a.cy*sim.W+a.cx]<=2)n++;
    sim.col.plugP+=dt*Math.min(n,4)*.025;if(sim.col.plugP>=1){sim.col.plugged=true;sim.col.plugP=1;hooks.audio.play('plug',{x:sim.ex+.5,y:sim.ey+.5,L:'S'});hooks.buzz(18);logEvent('Entrance plugged against rain')}
  }else if(!sim.col.plugged)sim.col.plugP=Math.max(0,sim.col.plugP-dt*.2);
  if(sim.col.plugged&&sim.col.rain<.2){sim.col.dryT+=dt;if(sim.col.dryT>6){sim.col.plugged=false;sim.col.plugP=0;sim.col.dryT=0;sim.mound[sim.ey*sim.W+sim.ex+2]+=2;sim.col.mound+=2;hooks.audio.play('unplug',{x:sim.ex+.5,y:sim.ey+.5,L:'S'});logEvent('Entrance reopened after the rain')}}else sim.col.dryT=0;
  if(sim.col.rain>.25&&!sim.col.plugged){
    sim.water[sim.entI]+=dt*sim.col.rain*2;
    if(sim.water[sim.entI]>.3&&(sim.col.floodT-=dt)<=0){sim.col.floodT=5;burstAlarm(sim.ex,sim.ey,2.5,2);}
  }
}
function colony(dt){
  const q=sim.col.queen,qc=q.cy*sim.W+q.cx;
  if(sim.water[qc]>.4)q.energy-=dt*.04;
  q.energy=Math.max(0,q.energy);
  if(sim.col.feeder&&sim.simT-sim.col.feedT>40)sim.col.feeder=0;
  const founding=sim.ants.length<10;   // a near-empty nest: the queen raises a few workers from her own body reserves, as a founding queen does
  if(founding)q.energy=Math.min(1,q.energy+dt*.004);
  const ff=(founding?Math.max(.5,clamp(sim.col.food/25,0,1)):clamp(sim.col.food/25,0,1))*(1-sim.col.disease*.7)*(q.energy>.15?1:0);
  sim.col.protein*=dexp(-dt*.012);
  if((sim.col.food>2||founding)&&ff>.1&&sim.brood.length<70*sim.SC*popB()**2&&sim.cham[qc]===CQ){
    sim.col.lay-=dt*ff*(sim.col.season==='Winter'?.15:1)*(1+Math.min(1.5,sim.col.protein/8));   // protein from prey boosts laying
    if(sim.col.lay<=0){
      sim.col.lay=4.5/Math.pow(sim.SC,.6)/layBoost();if(sim.col.food>=.4)sim.col.food-=.4;else q.energy-=.03;
      const al=(sim.col.season==='Summer'||sim.col.season==='Spring')&&sim.ants.length>=90&&sim.col.food>=100&&sim.col.alatesMade<Math.round(6*sim.SC)&&rnd()<.3;if(al)sim.col.alatesMade++;
      sim.brood.push({x:q.cx,y:q.cy,stage:0,t:0,ch:CQ,carried:false,wet:0,starve:0,alate:al});sim.dirty=true;hooks.audio.play('lay',{x:q.cx+.5,y:q.cy+.5,L:'U'});
    }
  }
  const fire=sim.col.species==='fire';   // v1.7: fire-ant nurses raft their brood through a flood
  for(let k=sim.brood.length-1;k>=0;k--){
    const b=sim.brood[k];let g=clamp(1-Math.abs((b.carried?sim.col.temp*.5+12:chT(b.ch))-27)/14,.25,1);
    if(b.stage===1){if(sim.col.food>.01){sim.col.food-=dt*.012*g;b.starve=0}else if(founding&&q.energy>.2){q.energy-=dt*.004*g;b.starve=0}else{b.starve+=dt;g=0}g*=((b.carried||(b.ch>=0&&sim.nurseIn[b.ch]>0))?1:.35)*(1+Math.min(.8,sim.col.protein/12))}
    if(!b.carried&&sim.water[b.y*sim.W+b.x]>.5)b.wet+=dt;
    if(b.wet>(fire&&b.ch>=0&&sim.nurseIn[b.ch]>=2?8:4)||b.starve>25){b.dead=true;sim.brood.splice(k,1);sim.col.midden+=.5;for(const a of sim.ants)if(a.item===b){a.item=null;if(a.carry===3)a.carry=0}continue}
    b.t+=dt*g*SPC().brood;
    if(b.stage===0&&b.t>16){b.stage=1;b.t=0}
    else if(b.stage===1&&b.t>24){b.stage=2;b.t=0}
    else if(b.stage===2&&b.t>16&&!b.carried){b.dead=true;sim.brood.splice(k,1);if(b.alate){const a=mkAnt('alate','alate',b.x,b.y,0);a.life=1e9;a.energy=1}else{const maj=rnd()<SPC().sold;mkAnt(maj?'soldier':'nurse',maj?'major':'minor',b.x,b.y,0)}sim.col.born++;sim.dirty=true;hooks.audio.play('hatch',{x:b.x+.5,y:b.y+.5,L:'U'})}
  }
  let neglected=0;for(const c of sim.corpses)if(sim.simT-c.t>25)neglected++;
  const capM=midCap();
  sim.col.midden=Math.max(0,sim.col.midden-dt*sim.col.midden*.0015*popB()**2*(sim.col.biome==='jungle'?1.3:sim.col.biome==='desert'?.6:1));   // old refuse slowly composts away (v1.4: faster on big maps, where thousands of ants die every few minutes)
  sim.col.disease=clamp(sim.col.disease+dt*((neglected*.0006+(sim.col.midden>capM?.006:0))*BIO().dis-.0025),0,1);
  {const st=sim.col.popMark<500?50:sim.col.popMark<2000?250:500;if(sim.ants.length>=sim.col.popMark+st){sim.col.popMark+=st;logEvent(`Population passed ${sim.col.popMark}`)}}   // v1.4: bigger steps for big colonies
  if(sim.col.disease>.3&&!sim.col.outbreak){sim.col.outbreak=true;logEvent('Disease outbreak in the nest')}else if(sim.col.disease<.1)sim.col.outbreak=false;
  sim.col.threat=sim.fights.some(f=>sim.simT-f.t<6&&Math.hypot(f.x-sim.ex,f.y-sim.ey)<10*sim.SC);
  if((sim.allocT-=dt)<=0){sim.allocT=3;allocate()}
  sim.col.needDig=sim.col.uAnts/sim.col.air>.08||!!neededRole()||sim.digPlan.some(p=>p.rubble);
  sim.col.planCD-=dt;
  const winter=sim.col.season==='Winter';
  if(sim.digT<0&&sim.col.planCD<=0&&!winter&&(sim.col.needDig||rnd()<dt*.03))planDig(); // crowding drives digging, plus slow exploratory tunnels
  if((sim.col.widenT-=dt)<=0){sim.col.widenT=6;if(!winter)lureDig();if(!winter&&sim.digPlan.filter(p=>p.widen).length<2&&sim.col.widened<60*sim.SC)findWiden()}
  if((sim.col.roleT-=dt)<=0){sim.col.roleT=10;
    sim.CH.forEach((h,i)=>{if(h.pending&&i!==sim.digCh&&!sim.digPlan.some(p=>p.ch===i))assignRole(i)});
    const nr=neededRole();if(nr){const sp=sim.CH.findIndex(h=>h.role==='spare'&&!h.locked);if(sp>=0)setRole(sp,nr)}}
  /* nuptial flight: winged queens and males leave together just after rain */
  if(sim.col.alatesWait&&sim.col.rain<.15&&sim.simT-sim.col.lastRainHi<25&&sim.simT-sim.col.lastFlightT>30&&!winter){
    let n=0;for(const a of sim.ants)if(a.role==='alate'&&a.L==='S'&&a.st!=='fly'){a.st='fly';a.ang=-PI/2+(rnd()-.5)*2;a.fz=0;n++}
    if(n){sim.col.lastFlightT=sim.simT;hooks.audio.play('flight',{x:sim.ex+.5,y:sim.ey+.5,L:'S'});hooks.toast(`Nuptial flight! ${n} alates took off`);logEvent(`${sim.col.season} nuptial flight: ${n} alates departed`)}
  }
  /* leafcutters: leaves feed the fungus garden, the garden feeds the colony */
  if(sim.col.species==='leafcutter'){
    const dry=sim.col.soilM<.06,mold=sim.col.midden>capM||sim.col.disease>.45;
    let gn=0;if(!(dry||mold))sim.CH.forEach((h,i)=>{if(h.role==='granary')gn+=sim.nurseIn[i]||0});   // v1.7: nurses tending the garden speed its recovery
    sim.col.garden=clamp(sim.col.garden+dt*(dry||mold?-.006:.01*(1+Math.min(.5,gn*.1))),0,1);
    if(capOf('granary')>0&&sim.col.leaf>0){const cv2=Math.min(sim.col.leaf,dt*(sim.col.leaf*.035+.02)*sim.col.garden);sim.col.leaf-=cv2;sim.col.food+=cv2*1.4;sim.col.gardenMade+=cv2*1.4}
    if(sim.col.garden<.35&&!sim.col.wither){sim.col.wither=true;const why=dry?'the soil has dried out':sim.col.midden>capM?'the midden is overflowing':'mold is spreading';logEvent(`The fungus garden is withering: ${why}`)}
    else if(sim.col.garden>.65&&sim.col.wither){sim.col.wither=false;logEvent('The fungus garden has recovered')}
  }
  /* roots creep down, and aphids on them leave honeydew in the tunnels */
  if((sim.col.rootT-=dt)<=0){sim.col.rootT=winter?6:2;growRoot()}
  if((sim.col.honeyT-=dt)<=0){sim.col.honeyT=18+rnd()*14;if(!winter&&sim.col.roots>4&&sim.uFood.filter(u=>u.k==='honeydew').length<3)for(let t=0;t<300;t++){const i=(G+1+((rnd()*(sim.H-G)*.45)|0))*sim.W+2+((rnd()*(sim.W-4))|0);if(sim.roots[i]!==1)continue;const j=sim.NB4.map(o=>i+o).find(j=>sim.soil[j]===0&&j!==sim.entI);if(j!==undefined){sim.uFood.push({x:j%sim.W,y:(j/sim.W)|0,k:'honeydew',amt:3});sim.dirty=true;break}}}
  if((sim.col.stabT-=dt)<=0){sim.col.stabT=3;stability()}
  /* v1.7: honeypot repletes and harvester granary sprouts */
  if(sim.col.species==='honeypot'||sim.repletes.length)repleteTick(dt);
  if(sim.col.species==='harvester'||sim.sprouts.length)sproutTick(dt);
  /* raids on the rival nest */
  if((sim.col.raidT-=dt)<=0){sim.col.raidT=5;const c={soldier:0};for(const a of sim.ants)if(a.role==='soldier')c.soldier++;const R=sim.rival,ag=S.aggr/100,fire=sim.col.species==='fire';
    if(!sim.col.raid&&!R.raidOn&&ag>0&&!winter&&sim.col.rain<.3&&R.pop>0&&!R.defeated&&c.soldier>=6&&sim.ants.length>=Math.max(30,R.pop*1.6)&&sim.col.food>40*Math.sqrt(sim.SC)&&sim.simT-sim.col.lastRaid>(fire?160:240)&&rnd()<.08*(.5+ag)*(fire?2:1))launchRaid()}
  if(sim.col.raid&&!sim.ants.some(a=>a.raid)){const o=sim.col.raid;sim.col.raid=null;logEvent(`Raid over: ${o.kills} rivals killed, ${o.loot.toFixed(0)} food carried home`)}
  if((sim.col.histT-=dt)<=0){sim.col.histT=5;sim.hist.push({t:sim.simT,p:sim.ants.length,f:sim.col.food});if(sim.hist.length>180)sim.hist.shift()}
}
export function tick(dt){
  sim.simT+=dt;sim.tickN++;
  if(S.season==='auto')sim.col.yearT+=dt;
  const sn=S.season==='auto'?SEASONS[Math.floor(sim.col.yearT/YEAR*4)%4]:S.season,SP=SEAS[sn];
  if(sn!==sim.col.season){const first=!sim.col.season;sim.col.season=sn;if(sn==='Spring')sim.col.alatesMade=0;if(!first){hooks.toast(`${sn} has arrived`);logEvent(`${sn} arrived`)}}
  const mean=S.season==='auto'?17+10*dcos(TAU*(sim.col.yearT/YEAR-.375)):SP.t,ph=sim.simT/240;
  const B=BIO();sim.col.temp=Math.min(B.hot,mean+B.dT+SP.a*B.amp*dsin(TAU*ph));sim.col.light=clamp(.6+.55*dsin(TAU*ph+.3),.4,1);
  if(sim.tickN%10===0){   // brood goes to whichever nursery sits closest to 27°C
    const ns=nurseries();let best=sim.col.pref,bd=sim.CH[sim.col.pref]&&sim.CH[sim.col.pref].role==='nursery'?Math.abs(chT(sim.col.pref)-27):1e9;
    for(const c of ns){const d=Math.abs(chT(c)-27);if(d+1.2<bd){bd=d;best=c}}
    if(best!==sim.col.pref){sim.col.pref=best;sim.dirty=true}
    let n=0;for(const b of sim.brood)if(!b.carried&&b.ch===sim.col.pref)n++;sim.col.prefFull=n>sim.CH[sim.col.pref].cells.length*1.3;
  }
  if(!sim.col.heat&&sim.col.temp>40){sim.col.heat=true;if(sim.col.heatLogged!==sim.col.season+Math.floor(sim.col.yearT/YEAR)){sim.col.heatLogged=sim.col.season+Math.floor(sim.col.yearT/YEAR);logEvent(`Midday heat ${fmtDeg(sim.col.temp)}: foragers shelter underground until dusk`)}}
  else if(sim.col.heat&&sim.col.temp<37)sim.col.heat=false;
  for(let k2=sim.spots.length-1;k2>=0;k2--)if((sim.spots[k2].t-=dt)<=0){sim.spots.splice(k2,1);sim.dirty=true}
  if(sim.tickN%30===0){const f=dexp(-.03*30*dt);for(let i=G*sim.W;i<sim.N;i++)if(sim.traffic[i])sim.traffic[i]*=f}
  weather(dt);
  const st=S.speed>=8?3:S.speed>=4?2:1;                 // grid systems run less often at high speed, with a matching larger step
  if(sim.tickN%st===0){pher(dt*st);waterStep(dt*st)}
  {const pb=popB();if(rnd()<dt*S.foodRate/100*.07*sim.SC*sim.SC*SP.food*B.food*pb*pb)spawnFood(pb>1&&rnd()<.5)}   // v1.4: big maps get more food, half of it within reach of the nest
  if(sim.tickN%300===0){let n=0;for(let i=0;i<sim.N;i++)if(sim.fQ[i]===4&&sim.fAmt[i]>0)n++;sim.col.leafCells=n}
  if(sim.col.leafCells<(sim.col.species==='leafcutter'?90:30)*sim.SC*sim.SC&&rnd()<dt*(sim.col.species==='leafcutter'?.09:.03)*sim.SC*sim.SC*B.leaf*SP.food*(.3+S.foodRate/100))spawnLeaf();
  aphidTick(dt);beetleTick(dt);wormTick(dt);predatorTick(dt);propTick(dt);beaconTick(dt);
  colony(dt);
  if(sim.tickN%2===0)encounters();
  rivalTick(dt);
  if(!sim.nurseIn||sim.nurseIn.length!==sim.CH.length)sim.nurseIn=new Int16Array(sim.CH.length);else sim.nurseIn.fill(0);let uA=0,aw=0;const fireU=sim.col.species==='fire';   // v1.4: no allocation per tick
  for(let k=sim.ants.length-1;k>=0;k--){
    const a=sim.ants[k];
    if(a.flown){sim.ants.splice(k,1);sim.col.alatesFlown++;continue}
    if(a.hp<=0){sim.rival.lostP++;die(k);continue}
    if(a.role==='alate'){aw++;if(sn==='Winter'&&rnd()<dt*.02){die(k);continue}}
    if(a.trapT>0)a.trapT-=dt;
    a.age+=dt*(1+sim.col.disease*1.5);
    a.energy-=a.role==='alate'?0:dt*(a.role==='queen'?.002:.005*SPC().burn)*(a.L==='S'?1+sim.col.rain*.6+(sim.col.temp>36?(sim.col.temp-36)*.05*(1-shadeAt(a.x,a.y)):0):1)*(sn==='Winter'?.6:1);
    if(a.panic>0)a.panic-=dt;if(a.rest>0)a.rest-=dt;if(a.bite>0)a.bite-=dt;
    if(a.role!=='queen'&&(a.age>a.life||a.energy<=0&&(a.energy=0,rnd()<dt*.035)||rnd()<dt*sim.col.disease*.004)){die(k);continue}   // starving ants weaken for a while before they die
    if(a.L==='U'){
      uA++;const ci=a.cy*sim.W+a.cx;
      if(a.role==='nurse'&&sim.cham[ci]>=0)sim.nurseIn[sim.cham[ci]]++;
      if(sim.water[ci]>.5&&a.role!=='queen'){if(fireU){a.energy-=dt*.01;if(sim.water[ci]>.85)a.panic=Math.max(a.panic,.4)}else{a.energy-=dt*.04;a.panic=Math.max(a.panic,.4)}}   // v1.7: fire ants shrug off a flood
      if(uMove(a,dt)){a.timer+=dt;brainU(a,dt)}
    }else updS(a,dt);
  }
  sim.col.uAnts=uA;sim.col.alatesWait=aw;
  for(let k=sim.sdec.length-1;k>=0;k--)if((sim.sdec[k].t-=dt)<=0)sim.sdec.splice(k,1);
  if(sim.dirty&&sim.simT-sim.lastBuild>.35*Math.max(1,S.speed/4))buildFields();
  goalsTick(dt);   // v1.3: milestones and alerts, checked once per sim second
}
