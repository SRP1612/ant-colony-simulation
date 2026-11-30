/* The colony inspector: what a tapped ant or creature is and is doing. */
import {sense} from '../sim/ants.js';
import {BIO,sim} from '../sim/state.js';
import {$,esc} from './dom.js';
import {syncJump} from './hud.js';
import {clamp} from '../util/math.js';
import {PROPS,shadeAt} from '../world/props.js';
/* inspector rows for predators (tap a spider or an antlion pit) */
function predInsp(a){
  if(a.kind==='spider'){
    const att=sim.ants.filter(x=>x.target===a).length,doing=a.dead?(a.gone||'Gone'):att?'Fighting off your ants':{prowl:'Prowling for a lone forager',stalk:'Stalking a forager',lunge:'Lunging!',eat:'Eating its catch',flee:'Driven off: fleeing',leave:'Leaving, well fed'}[a.st]||'';
    return{title:'Wolf spider',rows:[['Health',`${Math.max(0,Math.round(a.hp))} / ${a.maxhp}`],['Attackers',att],['Ants eaten',a.meals],['Doing',doing],['Where','Surface']]};
  }
  if(a.kind==='pit'){
    const doing=a.dead?'Filled in':a.fill>0?`Being filled with soil (${Math.round(a.fill*100)}%)`:a.known>0?'Known: ants skirt the rim':'Hidden in the sand';
    return{title:'Antlion pit',rows:[['Caught',a.caught],['Escaped',a.missed],['Filled',`${Math.round((a.fill||0)*100)}%`],['Doing',doing],['Where','Surface']]};
  }
  if(a.kind==='prop')return propInsp(a.p);
  return null;
}
/* v1.4: terrain props. The inspector holds a small wrapper; it reads as gone once the prop is removed (a toadstool fades) */
export const propInspObj=p=>({kind:'prop',p,L:'S',get x(){return p.x},get y(){return p.y},get dead(){return !!p.gone||!sim.props.includes(p)}});
function propInsp(p){
  const P=PROPS[p.k]||{},rows=[['What',P.what||''],['Ants',P.eff||'']];
  if(p.k==='mushrooms')rows.push(['State',p.t==null?'Fresh: the ground here stays damp':p.t<25?'Fading':'Fresh after the rain']);
  if(p.k==='grass_tuft'||p.k==='leaf_litter')rows.push(['Season',p.k==='leaf_litter'?(p.d?'Fresh fall':'Old litter'):p.f>=2?'Dry':'Green']);
  if(P.shade){const s=shadeAt(p.x,p.y);if(s>0)rows.push(['Shade',`${Math.round(s*100)}% cooler in the heat`])}
  rows.push(['Where','Surface']);
  return{title:P.name||p.k,rows};
}
/* ===================== colony inspector ===================== */
export let insp=null,inspFollow=true;
let inspGone=0;
const carryName=a=>a.carry===1?({leaf:'leaf fragment',cactus_fruit:'cactus fruit'}[a.ck]||a.ck||'food'):a.carry===2?'dirt pellet':a.carry===3?(a.item?['egg','larva','pupa'][a.item.stage]:'brood'):a.carry===4?'a dead nestmate':'nothing';
function kindName(a){
  if(a.kind==='beetle')return `${BIO().short} beetle`;
  if(a.kind==='worm')return 'Earthworm';
  if(a.rival)return a.caste==='major'?'Rival soldier':'Rival worker';
  return {queen:'Queen',nurse:'Nurse',excavator:'Excavator',forager:'Forager',scout:'Scout',soldier:'Soldier (major)',alate:'Alate (winged)'}[a.role]||a.role;
}
const SPECIES_NAME={harvester:'Harvester',leafcutter:'Leafcutter',fire:'Fire ant'};
function casteName(a){   // body type, separate from the job it is doing
  const sp=a.rival?'Rival':SPECIES_NAME[sim.col.species]||'';
  const c=a.role==='queen'?'queen':a.role==='alate'?'alate (winged)':a.caste==='major'?'soldier (major)':a.age<45&&!a.rival?'worker (young callow)':'worker (minor)';
  return `${sp} ${c}`.trim();
}
function jobName(a){return a.role==='queen'?'Laying eggs':a.role==='alate'?'Waiting for the nuptial flight':{nurse:'Nurse',excavator:'Excavator',forager:'Forager',scout:'Scout',soldier:'Guard'}[a.role]||a.role}
function describe(a){
  if(a.kind==='beetle')return sim.ants.some(x=>x.target===a)?'Fighting off the colony':'Wandering the ground';
  if(a.kind==='worm')return a.exposed?'Swarmed by workers in the tunnels':'Burrowing through the soil';
  if(a.raid)return a.rival?'Raiding your nest':a.L==='S'?'Marching on the rival nest':'Heading out on a raid';
  if(a.bite>0)return 'Biting the earthworm';
  if(a.snip>0)return 'Snipping a leaf';
  if(a.held>0&&a.heldK)return a.heldK==='web'?'Snagged in a spider web':a.pitCaught?'Caught by an antlion!':'Slipping on an antlion pit';   // v1.3
  if(a.target&&a.target.kind==='spider')return 'Fighting the wolf spider';
  if(a.fillPit)return 'Carrying soil to fill an antlion pit';
  if(a.target)return a.target.kind==='beetle'?'Fighting the beetle':a.rival?'Fighting your ants':'Fighting a rival';
  if(a.tend>0)return a.rival?'Milking your aphids':'Tending aphids';
  if(a.rival){if(a.carry)return 'Carrying food to the rival nest';if(a.caste==='major')return a.raidP?'Raiding an aphid pasture':'Patrolling';return 'Foraging'}
  if(a.role==='alate')return a.st==='fly'?'Flying off on the nuptial flight':a.L==='S'?'Waiting near the entrance for rain':'Heading up for the nuptial flight';
  if(a.trapT>0)return 'Trapped by a cave-in!';
  if(a.panic>0)return 'Alarmed';
  const U=a.L==='U';
  switch(a.role){
    case 'queen':return sim.col.feeder?'Being fed by a nurse':sim.col.food>2&&a.energy>.15?(sim.col.season==='Winter'?'Resting through winter':'Laying eggs'):'Resting, too hungry to lay';
    case 'nurse':if(a.carry===3)return `Moving brood to ${sim.CH[a.dest]?sim.CH[a.dest].name:'a nursery'}`;if(a.task==='feed')return 'Feeding the queen';if(a.carry===4)return 'Carrying a corpse to the midden';return 'Tending brood';
    case 'excavator':
      if(a.carry===2)return U?'Hauling dirt up the shaft':'Dumping dirt on the mound';
      if(a.carry===4)return 'Carrying a corpse to the midden';
      if(sim.col.wantPlug&&!sim.col.plugged)return 'Plugging the entrance against rain';
      if(U&&sim.digT>=0&&Math.abs(sim.digT%sim.W-a.cx)+Math.abs(((sim.digT/sim.W)|0)-a.cy)===1)return sim.col.digWiden?'Widening shaft':sim.col.digBypass?'Digging a bypass':'Digging a tunnel';
      if(U&&sim.digT>=0)return sim.col.digWiden?'Heading off to widen a shaft':'Heading to the dig site';
      return U?(sim.col.season==='Winter'?'Huddling near the queen':'Waiting for digging work'):'Heading home';
    case 'forager':case 'scout':
      if(U){if(a.carry===1)return `Storing ${a.ck||'food'} in the granary`;if(sim.col.season==='Winter'&&a.id%8!==0)return 'Huddling near the queen';if(a.rest>0)return 'Resting';return 'Heading out to forage'}
      if(a.carry===1)return `Carrying ${a.ck||'food'} home`;
      if(a.st==='home')return 'Heading home';
      if(a.role==='scout')return 'Scouting for new food';
      return Math.max(sense(sim.food,a,0,0),sense(sim.food,a,-.55,0),sense(sim.food,a,.55,0))>.05?'Following food trail':'Searching for food';
    case 'soldier':
      if(!U)return a.rally?'Rallying to a fight':a.guardP?'Guarding an aphid pasture':'Patrolling';
      return sim.col.threat?'Rushing out to defend':'Guarding the entrance';
  }
  return '';
}
export function openInsp(o){insp=o;inspGone=0;$('#insp').hidden=false;$('#stats').hidden=true;$('#statsBtn').setAttribute('aria-expanded','false');updInsp();syncJump()}
export function closeInsp(){insp=null;const el=document.getElementById('insp');if(el)el.hidden=true;if(typeof syncJump==='function'&&document.getElementById('jump'))syncJump()}
function updInsp(){
  if(!insp)return;
  const a=insp,gone=a.dead?'Died':a.flown?'Flew off on the nuptial flight':a.home?'Went inside the rival nest':'';
  if(gone&&!inspGone)inspGone=performance.now();
  if(inspGone&&performance.now()-inspGone>4000){closeInsp();return}
  $('#inspTitle').textContent=kindName(a);
  {const pr=predInsp(a);if(pr){$('#inspTitle').textContent=pr.title;$('#inspBody').innerHTML=pr.rows.map(r=>`<div class="r"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('');return}}   // v1.3: spider, antlion pit
  const where=a.kind==='worm'?'Underground':a.kind==='beetle'||a.rival?'Surface':a.L==='S'?'Surface':(sim.cham[a.cy*sim.W+a.cx]>=0&&sim.CH[sim.cham[a.cy*sim.W+a.cx]].name?sim.CH[sim.cham[a.cy*sim.W+a.cx]].name:'Tunnels');
  const rows=a.kind==='beetle'||a.kind==='worm'?[['Health',`${Math.max(0,Math.round(a.hp))} / ${a.maxhp}`],['Attackers',a.kind==='worm'?sim.ants.filter(x=>x.L==='U'&&x.bite>0&&Math.hypot(x.x-a.x,x.y-a.y)<3).length:sim.ants.filter(x=>x.target===a).length],['Doing',gone||describe(a)]]
    :a.rival?[['Caste',casteName(a)],['Health',`${Math.max(0,Math.min(100,Math.round(a.hp/(a.caste==="major"?2.2:1)*100)))}%`],['Carrying',carryName(a)],['Doing',gone||describe(a)],['Where',where]]   // rivals track health, not energy
    :[['Caste',casteName(a)],['Job',jobName(a)],['Age',`${Math.round(a.age)} s`],['Energy',`${Math.round(clamp(a.energy??1,0,1)*100)}%`],['Carrying',carryName(a)],['Doing',gone||describe(a)],['Where',where]];
  $('#inspBody').innerHTML=rows.map(r=>`<div class="r"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('');
}
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
$('#inspClose').addEventListener('click',closeInsp);
$('#inspFollow').addEventListener('click',e=>{inspFollow=!inspFollow;e.currentTarget.setAttribute('aria-pressed',String(inspFollow))});
setInterval(updInsp,250);
}
