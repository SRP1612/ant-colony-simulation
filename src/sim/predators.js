/* v1.3 predators: wolf spiders, antlion pits and webs. */
import {PRED,S} from '../config.js';
import {die,turnTo} from './ants.js';
import {recordFight} from './combat.js';
import {burstAlarm,scented} from './fields.js';
import {buildGrid,GC,grid,hypGT,hypLT} from './grid.js';
import {hooks} from './hooks.js';
import {BIO,logEvent,popB,sim} from './state.js';
import {clamp,datan2,dcos,dsin,PI,TAU} from '../util/math.js';
import {rnd} from '../util/rng.js';
let pmask=null;
const isNight=()=>sim.col.light<.62,predBio=()=>PRED.bio[sim.col.biome]||PRED.bio.forest,pitCap=()=>Math.round(predBio().pits*1.6*sim.SC*sim.SC);
export function contentInit(){sim.spiders=[];sim.pits=[];sim.webs=[];sim.pmDirty=true;if(S.predators)seedPits()}
function seedPits(){const n=Math.round(predBio().pits*sim.SC*sim.SC*(.6+rnd()*.6));for(let k=0;k<n;k++)placePit(k===0&&sim.col.biome==='desert');sim.pmDirty=true}
export function placePit(near){
  const mo=BIO().moss;
  for(let t=0;t<60;t++){
    let x=3+rnd()*(sim.W-6),y=3+rnd()*(sim.H-6);
    if(near){const a=rnd()*TAU,d=(9+rnd()*7)*Math.sqrt(sim.SC);x=clamp(sim.ex+dcos(a)*d,3,sim.W-4);y=clamp(sim.ey+dsin(a)*d,3,sim.H-4)}
    const i=(y|0)*sim.W+(x|0);
    if(sim.tA[i]>mo-.02||Math.hypot(x-sim.ex,y-sim.ey)<8||Math.hypot(x-sim.rival.x,y-sim.rival.y)<6||sim.pits.some(p=>Math.hypot(p.x-x,p.y-y)<6))continue;   // sandy litter, not moss
    let ok=true;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(sim.rock[i+dy*sim.W+dx]||sim.pcov&&sim.pcov[i+dy*sim.W+dx])ok=false;if(!ok)continue;   // v1.4: not under a prop
    const p={kind:'pit',id:sim.nid++,x:(x|0)+.5,y:(y|0)+.5,r:PRED.pit.r,fill:0,caught:0,missed:0,known:0,age:0,dead:false,L:'S'};sim.pits.push(p);sim.pmDirty=true;return p;
  }
  return null;
}
export function spawnSpider(x,y){
  if(x==null){const side=(rnd()*4)|0;x=side===0?2:side===1?sim.W-3:3+rnd()*(sim.W-6);y=side===2?2:side===3?sim.H-3:3+rnd()*(sim.H-6)}
  const P0=PRED.spider,s={kind:'spider',role:'spider',caste:'spider',id:sim.nid++,x,y,ang:datan2(sim.H/2-y,sim.W/2-x)+(rnd()-.5),hp:P0.hp,maxhp:P0.hp,L:'S',
    timer:0,age:0,st:'prowl',preyId:0,_p:null,lungeT:0,eatT:0,cool:2,look:0,meals:0,swarmT:0,engaged:false,dead:false,energy:1,carry:0,mv:1};
  sim.spiders.push(s);sim.col.spidersSeen++;
  hooks.audio.play('spider',{x,y,L:'S'});hooks.toast('A wolf spider is hunting near your foragers');
  logEvent(isNight()?'A wolf spider crept in under cover of night':'A wolf spider crept onto the ground');
  return s;
}
export function spinWeb(x,y){
  if(sim.webs.length>=2+Math.round(sim.SC)||Math.hypot(x-sim.ex,y-sim.ey)<5||x<2||y<2||x>sim.W-3||y>sim.H-3||sim.rock[(y|0)*sim.W+(x|0)])return;
  sim.webs.push({kind:'web',id:sim.nid++,x,y,t:100+rnd()*60,hp:3});sim.pmDirty=true;
}
/* the grid is built once per tick, the first time a spider looks (no ant moves during the spiders' turn; one caught
   by a spider is dead and skipped) */
const gridNow=()=>{if(grid.stamp!==sim.tickN*2)buildGrid(sim.tickN*2)};
function preyLone(a){
  gridNow();const g=grid,bx=(a.x/GC)|0,by=(a.y/GC)|0;let n=0;
  for(let yy=by-1;yy<=by+1;yy++)for(let xx=bx-1;xx<=bx+1;xx++){if(xx<0||yy<0||xx>=g.gw||yy>=g.gh)continue;
    for(let s=g.head[yy*g.gw+xx];s>=0;s=g.next[s]){const b=g.item[s];if(b!==a&&!b.dead&&b.L==='S'&&Math.abs(b.x-a.x)<3&&Math.abs(b.y-a.y)<3&&++n>=2)return false}}
  return true;
}
function findPrey(s){
  let best=null,bs=-1e9,bk=1e9;gridNow();
  const g=grid,bx=(s.x/GC)|0,by=(s.y/GC)|0,R=Math.ceil(10/GC);
  for(let yy=by-R;yy<=by+R;yy++)for(let xx=bx-R;xx<=bx+R;xx++){if(xx<0||yy<0||xx>=g.gw||yy>=g.gh)continue;
  for(let q=g.head[yy*g.gw+xx];q>=0;q=g.next[q]){const a=g.item[q];
    if(a.dead||a.L!=='S'||a.caste!=='minor'||a.raid||a.role==='alate')continue;
    const dx=a.x-s.x,dy=a.y-s.y,d2=dx*dx+dy*dy;if(d2>100)continue;
    const webbed=a.held>0&&a.heldK==='web',i=(a.y|0)*sim.W+(a.x|0),trail=sim.food[i]+sim.home[i]*.35;
    if(!webbed&&(trail>.9||hypLT(a.x-sim.ex,a.y-sim.ey,6)||!preyLone(a)))continue;   // trail ants are safe in numbers, and so is the crater
    const sc=(webbed?50:0)-Math.sqrt(d2)-trail*3;if(sc>bs||sc===bs&&g.slot[q]<bk){bs=sc;best=a;bk=g.slot[q]}   // ties: the first in sim.ants order, as the full scan did
  }}
  return best;
}
function edgeAngle(s){const d=[s.x,sim.W-s.x,s.y,sim.H-s.y],m=d.indexOf(Math.min(...d));return[PI,0,-PI/2,PI/2][m]}
function catchAnt(s,a){
  const k=sim.ants.indexOf(a);s._p=null;s.preyId=0;if(k<0){s.st='prowl';return}
  const x=a.x,y=a.y,n0=sim.sdec.length;die(k);if(sim.sdec.length>n0)sim.sdec.pop();   // the spider carries the body off
  s.meals++;sim.col.spiderKills++;s.st='eat';s.eatT=5+rnd()*3;
  burstAlarm(x,y,3,2.5);recordFight(x,y);
  for(const b of sim.ants)if(b.L==='S'&&b.caste==='minor'&&Math.abs(b.x-x)<4&&Math.abs(b.y-y)<4)b.panic=1.6;
  hooks.audio.play('spider',{x,y,L:'S'});logEvent(`A wolf spider caught a ${a.role==='scout'?'scout':'forager'}`);
  if(rnd()<.55)spinWeb(x,y);
}
function spMove(s,sp,dt){
  const nx=s.x+dcos(s.ang)*sp*dt,ny=s.y+dsin(s.ang)*sp*dt;
  if(nx<1||ny<1||nx>=sim.W-1||ny>=sim.H-1)return false;
  if(sim.rock[(ny|0)*sim.W+(nx|0)])s.ang+=PI*.5+rnd()*PI;else{s.x=nx;s.y=ny}
  return true;
}
/* v1.7.1: what each spider's turn used to find with its own pass over every ant (a count, a `near` array and, for a
   bite, a filter), worked out for all spiders in one pass before their turns, into scratch reused from tick to tick:
   per spider (by index) its attackers (target === it, any layer) and the surface ants within reach that aren't, each in
   sim.ants order with that order's index (slot). During the spiders' turns no ant moves or changes layer, and a target
   only ever becomes the spider whose turn it is, from no target; the one change is an ant a spider catches, which dies
   (a.dead) and is skipped. So each list is exactly what that spider's own pass would have found. */
const spA=[],spAs=[],spAn=[],spN=[],spNs=[],spNn=[],eng=[],engA=[];let engN=0;
function scratch(L,n){while(L.length<n)L.push([])}
function spiderLists(){
  const S=sim.spiders,n=S.length;scratch(spA,n);scratch(spAs,n);scratch(spN,n);scratch(spNs,n);
  for(let j=0;j<spA.length;j++){for(let q=0;q<(spAn[j]||0);q++)spA[j][q]=null;for(let q=0;q<(spNn[j]||0);q++)spN[j][q]=null;spAn[j]=0;spNn[j]=0}
  if(!n)return;
  const ants=sim.ants;
  for(let k=0;k<ants.length;k++){const a=ants[k],t=a.target;
    if(t&&t.kind==='spider')for(let j=0;j<n;j++)if(S[j]===t){spA[j][spAn[j]]=a;spAs[j][spAn[j]++]=k;break}
    if(a.L!=='S')continue;
    for(let j=0;j<n;j++){const s=S[j];if(t===s)continue;const dx=a.x-s.x,dy=a.y-s.y;if(dx*dx+dy*dy<4.4){spN[j][spNn[j]]=a;spNs[j][spNn[j]++]=k}}
  }
}
/* one spider's turn; returns true when it is gone (killed, driven off, or left); j is its index when the lists were made */
function spiderStep(s,dt,night,j){
  const PS=PRED.spider;s.timer+=dt;s.age+=dt;if(s.cool>0)s.cool-=dt;
  if(s.hp<=0){
    for(let q=0;q<6;q++){const a=rnd()*TAU,d=rnd()*1.6,j=Math.round(s.y+dsin(a)*d)*sim.W+Math.round(s.x+dcos(a)*d);if(j>0&&j<sim.N&&!sim.rock[j]){sim.fAmt[j]=Math.min(14,sim.fAmt[j]+5);sim.fQ[j]=3}}
    sim.col.spiders++;s.gone='Killed by your ants';hooks.audio.play('victory',{x:s.x,y:s.y,L:'S'});hooks.toast('Wolf spider killed: meat for the colony');logEvent('Wolf spider killed by the colony (+meat)');return true;
  }
  if(!s._p&&s.preyId){s._p=sim.ants.find(a=>a.id===s.preyId)||null;if(!s._p)s.preyId=0}   // after a load
  const A=spA[j],As=spAs[j],An=spAn[j],Nr=spN[j],Ns=spNs[j],Nn=spNn[j];
  let att=0,all=0,nn=0;for(let q=0;q<An;q++){const a=A[q];if(a.dead)continue;all++;if(a.L==='S')att++}
  for(let q=0;q<Nn;q++)if(!Nr[q].dead)nn++;
  engN=0;
  if(nn){const grp=nn+att;   // soldiers and groups fight; a lone worker backs off and raises the alarm
    for(let q=0;q<Nn;q++){const a=Nr[q];if(a.dead||a.target||a.held>0||a.role==='alate'||a.st==='fly')continue;
      if(a.caste==='major'||(grp>=3&&a.carry!==1&&rnd()<.15)){a.target=s;engA[engN]=a;eng[engN++]=Ns[q];if(!s.engaged){s.engaged=true;hooks.audio.play('fightStart',{x:s.x,y:s.y,L:'S'})}recordFight(s.x,s.y)}
      else if(rnd()<.2){a.panic=1.4;a.ang=datan2(a.y-s.y,a.x-s.x);burstAlarm(s.x,s.y,2,1)}}}
  if(att){
    s.swarmT+=dt;
    if(rnd()<dt*PS.bite){   // a random one of the ants on it now (the earlier attackers and the ones that just joined), in sim.ants order
      let m=(rnd()*(all+engN))|0,v=null,p=0,e=0;
      while(!v&&(p<An||e<engN)){
        if(p<An&&A[p].dead){p++;continue}
        const useA=p<An&&(e>=engN||As[p]<eng[e]),c=useA?A[p]:engA[e];
        if(m--===0)v=c;if(useA)p++;else e++;
      }
      for(let q=0;q<engN;q++)engA[q]=null;
      if(v){v.hp-=.8;hooks.audio.play('spider',{x:s.x,y:s.y,L:'S'})}}
    if(rnd()<dt*2){burstAlarm(s.x,s.y,2,1.2);recordFight(s.x,s.y)}
    if(s.st!=='flee'&&(s.swarmT>3&&att>=2||s.hp<s.maxhp*.2)){s.st='flee';s._p=null;s.preyId=0;sim.col.spidersDriven++;logEvent('Your ants drove the wolf spider off');hooks.toast('Wolf spider driven off')}
  }else{s.engaged=false;s.swarmT=Math.max(0,s.swarmT-dt)}
  s.hp=Math.min(s.maxhp,s.hp+dt*.15);
  let sp=PS.prowl;const pr=s._p&&!s._p.dead&&s._p.L==='S'?s._p:null;
  switch(s.st){
    case 'prowl':{
      s.ang+=(rnd()-.5)*.25;
      if(Math.hypot(s.x-sim.ex,s.y-sim.ey)<8*Math.sqrt(sim.SC))turnTo(s,datan2(s.y-sim.ey,s.x-sim.ex),dt*2);   // keeps clear of the guarded crater
      if(s.cool<=0&&(s.look-=dt)<=0){s.look=.5;const p=findPrey(s);if(p){s._p=p;s.preyId=p.id;s.st='stalk'}}
      if(s.timer>PS.stay||(!night&&s.timer>90&&rnd()<dt*.01))s.st='leave';
      if(night&&rnd()<dt*.04){const i=(s.y|0)*sim.W+(s.x|0);if(sim.food[i]+sim.home[i]*.35>.5)spinWeb(s.x,s.y)}   // webs go across the trails, where prey walks
      break}
    case 'stalk':{
      if(!pr){s.st='prowl';s._p=null;s.preyId=0;break}
      const d=Math.hypot(pr.x-s.x,pr.y-s.y);
      if(d>14||(rnd()<dt*.5&&!(pr.held>0)&&!preyLone(pr))){s.st='prowl';s._p=null;s.preyId=0;s.cool=3;break}   // it joined others: too risky
      turnTo(s,datan2(pr.y-s.y,pr.x-s.x),dt*3);sp=pr.held>0?PS.stalk*1.6:PS.stalk;
      if(d<PS.reach){s.st='lunge';s.lungeT=.55;hooks.audio.play('spider',{x:s.x,y:s.y,L:'S'})}
      break}
    case 'lunge':{
      if(!pr){s.st='prowl';s._p=null;s.preyId=0;break}
      s.lungeT-=dt;s.ang=datan2(pr.y-s.y,pr.x-s.x);sp=PS.lunge;
      if(Math.hypot(pr.x-s.x,pr.y-s.y)<.9){catchAnt(s,pr);sp=0;break}
      if(s.lungeT<=0){s.st='prowl';s.cool=4;s._p=null;s.preyId=0;pr.panic=2;burstAlarm(pr.x,pr.y,2.5,1.5)}   // missed: the forager bolts
      break}
    case 'eat':sp=0;if((s.eatT-=dt)<=0){s.st=s.meals>=PS.meals?'leave':'prowl';s.cool=6}break;
    default:turnTo(s,edgeAngle(s),dt*(s.st==='flee'?4:1.2));sp=s.st==='flee'?3.6:1.8;   // flee / leave
  }
  if(att&&s.st!=='flee')sp=Math.min(sp,.5);
  s.mv=sp>0?1:0;
  if(sp>0&&!spMove(s,sp,dt)){if(s.st==='flee'||s.st==='leave'){s.gone=s.st==='flee'?'Driven off by your ants':'Left, well fed';return true}s.ang+=PI*.5+rnd()*PI}
  return false;
}
function buildPMask(){
  if(!pmask||pmask.length!==sim.N)pmask=new Uint8Array(sim.N);else pmask.fill(0);
  const mark=(x,y,r,b)=>{for(let yy=Math.max(0,Math.floor(y-r));yy<=Math.min(sim.H-1,y+r);yy++)for(let xx=Math.max(0,Math.floor(x-r));xx<=Math.min(sim.W-1,x+r);xx++)pmask[yy*sim.W+xx]|=b};
  for(const p of sim.pits)mark(p.x,p.y,p.r+2,1);for(const w of sim.webs)mark(w.x,w.y,1.2,2);sim.pmDirty=false;
}
const pitById=id=>{for(const p of sim.pits)if(p.id===id)return p;return null};
function fillPit(p,msg){
  const k=sim.pits.indexOf(p);if(k<0)return;sim.pits.splice(k,1);p.dead=true;sim.pmDirty=true;sim.col.pitsFilled++;
  const j=(p.y|0)*sim.W+(p.x|0);if(!sim.rock[j])sim.mound[j]+=.8;   // a little patch of fresh soil where it was
  for(const a of sim.ants)if(a.pitId===p.id&&a.heldK==='pit'){a.held=0;a.heldK='';a.pitCaught=0}
  for(const a of sim.rivals)if(a.pitId===p.id&&a.heldK==='pit'){a.held=0;a.heldK='';a.pitCaught=0}
  logEvent(msg);
}
export function fillPitAt(x,y){for(const p of sim.pits)if(Math.hypot(p.x-x,p.y-y)<p.r+1){fillPit(p,'You filled in an antlion pit');hooks.audio.play('place');hooks.buzz(8);return true}return false}
/* an ant (or rival) that reaches a pit's slope: the colony may already know to skirt it, else it slides in */
function pitCheck(a,riv){
  for(const p of sim.pits){const dx=a.x-p.x,dy=a.y-p.y;if(hypGT(dx,dy,p.r+1.8))continue;const d=Math.hypot(dx,dy);
    if(!riv&&p.known>0&&!(a.panic>0)){turnTo(a,datan2(dy,dx),.6);const i=(a.y|0)*sim.W+(a.x|0);if(sim.alarm[i]<.35){sim.alarm[i]=.35;scented(i)}if(d>p.r*.8)return}   // learned: mark the rim and walk round
    if(d<p.r&&sim.simT>(a.pitFree||0)){
      const P0=PRED.pit,ch=(a.caste==='major'?P0.soldierP:P0.catchP)*(p.known>0?.5:1)*(sim.col.season==='Winter'?.4:1);
      a.heldK='pit';a.pitId=p.id;a.pitFree=sim.simT+4;hooks.audio.play('antlion',{x:p.x,y:p.y,L:'S'});
      if(rnd()<ch){a.held=P0.hold;a.pitCaught=1;a.panic=0}
      else{a.held=.7;a.pitCaught=0;a.ang=datan2(dy,dx);p.missed++;if(!riv){sim.col.pitEscapes++;burstAlarm(p.x,p.y,p.r+1,1.6)}}
      p.known=P0.known;   // either way, the colony learns where it is
    }
    return;
  }
}
/* drags a caught ant to the bottom; returns true if it died */
function pitHeld(a,k,riv){
  const p=pitById(a.pitId);if(!p){a.held=0;a.heldK='';a.pitCaught=0;return false}
  if(!a.pitCaught)return false;
  a.x+=(p.x-a.x)*.3;a.y+=(p.y-a.y)*.3;a.ang+=(rnd()-.5)*2;
  if(a.held>.12)return false;
  p.caught++;a.heldK='';a.pitCaught=0;a.held=0;
  if(riv){a.hp=0;return false}
  const n0=sim.sdec.length;die(k);if(sim.sdec.length>n0)sim.sdec.pop();sim.col.pitCatches++;burstAlarm(p.x,p.y,p.r+1,2);
  logEvent(`An antlion caught a ${a.caste==='major'?'soldier':a.role}`);return true;
}
function predContact(dt){
  for(const a of sim.ants)if(a.fillPit&&a.L==='S'){const p=pitById(a.fillPit);if(!p)continue;   // excavators carry soil to a known pit
    turnTo(a,datan2(p.y-a.y,p.x-a.x),.8);
    if(hypLT(p.x-a.x,p.y-a.y,p.r+.4)){a.carry=0;a.fillPit=0;a.dumpR=2.5+rnd()*4;a.ang+=PI;p.fill+=.25;hooks.audio.play('drop',{x:p.x,y:p.y,L:'S'});if(p.fill>=1)fillPit(p,'Excavators filled in an antlion pit with soil')}}
  if(!sim.pits.length&&!sim.webs.length)return;
  if(sim.pmDirty||!pmask||pmask.length!==sim.N)buildPMask();
  for(let k=sim.ants.length-1;k>=0;k--){const a=sim.ants[k];if(a.L!=='S'||a.st==='fly')continue;
    if(a.heldK){if(a.held>0||a.pitCaught){if(a.heldK==='pit')pitHeld(a,k,false);continue}a.heldK=''}
    const m=pmask[(a.y|0)*sim.W+(a.x|0)];if(!m)continue;
    if(m&2)for(const w of sim.webs)if(Math.abs(a.x-w.x)<.85&&Math.abs(a.y-w.y)<.85&&sim.simT>(a.webFree||0)){a.held=a.caste==='major'?.6:1.8;a.heldK='web';a.webFree=sim.simT+a.held+3;w.hp-=1;sim.col.webbed++;break}
    if(m&1&&!(a.held>0)&&!a.fillPit)pitCheck(a,false);
  }
  for(const r of sim.rivals){
    if(r.heldK){if(r.held>0||r.pitCaught){if(r.heldK==='pit')pitHeld(r,-1,true);continue}r.heldK=''}
    if(pmask[(r.y|0)*sim.W+(r.x|0)]&1)pitCheck(r,true);
  }
}
/* known pits close to the nest get soil from excavators on their way out */
function assignFillers(){
  const R=18*Math.sqrt(sim.SC);
  for(const a of sim.ants)if(a.fillPit&&(a.carry!==2||a.L!=='S'||!pitById(a.fillPit))){a.fillPit=0;a.dumpR=2.5+rnd()*4}
  for(const p of sim.pits){if(!(p.known>0)||Math.hypot(p.x-sim.ex,p.y-sim.ey)>R)continue;
    let n=0;for(const a of sim.ants)if(a.fillPit===p.id)n++;
    for(const a of sim.ants){if(n>=2)break;if(a.L==='S'&&a.role==='excavator'&&a.carry===2&&!a.fillPit){a.fillPit=p.id;a.dumpR=99;n++}}}
}
export function setPredators(on){
  if(!on){for(const s of sim.spiders)s.dead=true;for(const p of sim.pits)p.dead=true;sim.spiders=[];sim.pits=[];sim.webs=[];
    for(const L of [sim.ants,sim.rivals])for(const a of L){if(a.heldK){a.held=0;a.heldK='';a.pitCaught=0}if(a.target&&a.target.kind==='spider')a.target=null;if(a.fillPit){a.fillPit=0;a.dumpR=2.5+rnd()*4}}}
  else if(!sim.pits.length)seedPits();
  sim.pmDirty=true;
}
export function predatorTick(dt){
  if(!S.predators){if(sim.spiders.length||sim.pits.length||sim.webs.length)setPredators(false);return}
  const PS=PRED.spider,B=predBio(),night=isNight(),winter=sim.col.season==='Winter';
  if(sim.col.spiderCD>0)sim.col.spiderCD-=dt;
  if(!winter&&sim.col.spiderCD<=0&&sim.spiders.length<Math.round((sim.SC>1.6?2:1)*popB())&&rnd()<dt*PS.rate*B.spider*(night?2.4:.45)*Math.sqrt(sim.SC))spawnSpider();
  if(!winter&&B.pits>0&&sim.pits.length<pitCap()&&rnd()<dt*.0015*B.pits)placePit();
  spiderLists();
  for(let k=sim.spiders.length-1;k>=0;k--)if(spiderStep(sim.spiders[k],dt,night,k)){sim.spiders[k].dead=true;sim.spiders.splice(k,1);sim.col.spiderCD=PS.cd*(.7+rnd()*.6)}
  for(let k=sim.webs.length-1;k>=0;k--){const w=sim.webs[k];if((w.t-=dt)<=0||w.hp<=0){sim.webs.splice(k,1);sim.pmDirty=true}}
  for(const p of sim.pits){p.age+=dt;if(p.known>0)p.known-=dt}
  if(sim.tickN%2===0)predContact(dt*2);
  if(sim.tickN%30===0)assignFillers();
}
