/* Goals panel and cards, alerts, the tool hint and the first-run coach. */
import {fmtDeg} from '../util/units.js';
import {AudioManager} from '../audio.js';
import {CQ,S,saveS} from '../config.js';
import {GOALS,goalsDone,goalsNext,goalsState} from '../sim/goals.js';
import {popB,sim} from '../sim/state.js';
import {log as logEvent,summary} from '../bridge.js';
const wEnt=()=>(summary()||{}).wEnt||0,antsN=()=>(summary()||{}).n||0;
import {$,cv,esc} from './dom.js';
import {buzz,setSpeed,toast} from './hud.js';
import {insp} from './inspector.js';
import {fmtT,statsKey} from './stats.js';
import {foodType,nudgeNow,tempMode,toolBtns} from './tools.js';
const leafy=()=>!!(sim.col&&sim.col.species==='leafcutter');
import {page} from '../view.js';
let glEggT=0,glSeeded=false;
export const glAl={};   // per alert: {on, t: sim time last shown, r: real time last shown}
/* the page's side of the goals: the HUD badge, the panel, the card for a goal just reached, and the alerts' memory */
export function goalsReset(){glEggT=sim.simT;for(const k in glAl)delete glAl[k]}
export function goalsChanged(){syncGoalsBtn();if(!$('#goalsDlg').hidden)renderGoals()}
export function goalReached(hit){
  const nx=goalsNext(1)[0];   // several goals in one check (common at 16x) share one card
  noteCard({kind:'goal',icon:'★',small:`${hit.length>1?hit.length+' goals':'Goal'} reached · ${goalsDone()}/${GOALS.length}`,title:hit.map(x=>x.title).join(' · '),sub:nx?`Next: ${nx.title}`:'Every goal reached. A legendary colony!',ms:5200,tap:openGoals});
  AudioManager.play('milestone',{force:true});buzz(30);
}
export function syncGoalsBtn(){if(!sim.col)return;const n=`${goalsDone()}/${GOALS.length}`,el=$('#goalsN');if(el.textContent!==n){el.textContent=n;$('#goalsBtn').setAttribute('aria-label',`Goals: ${n} reached`)}}
/* ---- goals panel ---- */
function renderGoals(){
  const g=goalsState(),done=goalsDone(),next=new Set(goalsNext(3).map(x=>x.id));
  $('#goalsTitle').textContent=`Goals · ${done}/${GOALS.length}`;$('#goalsBar').style.width=`${done/GOALS.length*100}%`;
  $('#goalsNote').textContent=done===GOALS.length?'Every goal reached. A legendary colony!':'Goals belong to this colony and save with it. They’re reached on their own as the colony grows; the hints say how to help.';
  const item=(x,cls,mark,sub)=>`<div class="gItem ${cls}"><span class="gMark" aria-hidden="true">${mark}</span><div><b>${esc(x.title)}</b><small>${esc(sub)}</small></div></div>`;
  const todo=GOALS.filter(x=>g.done[x.id]==null),fin=GOALS.filter(x=>g.done[x.id]!=null).sort((p,q)=>g.done[q.id]-g.done[p.id]);
  let h='';
  if(todo.length)h+=`<div class="gSec">Up next</div>`+todo.filter(x=>next.has(x.id)).map(x=>item(x,'next','',x.hint)).join('');
  if(todo.length>3)h+=`<div class="gSec">Later</div>`+todo.filter(x=>!next.has(x.id)).map(x=>item(x,'later','',x.hint)).join('');
  if(fin.length)h+=`<div class="gSec">Reached</div>`+fin.map(x=>item(x,'done','✓',`Reached at ${fmtT(g.done[x.id])} sim time`)).join('');
  $('#goalsList').innerHTML=h;
}
export function openGoals(){renderGoals();$('#goalsDlg').hidden=false}
/* ---- cards: milestone toasts and alert banners, stacked at the top of the glass ---- */
function noteCard(o){
  const box=$('#noteBox');if(o.kind==='goal')box.querySelectorAll('.ncard.goal').forEach(e=>e.remove());
  while(box.children.length>=2)(box.querySelector('.ncard.goal')||box.firstChild).remove();   // never more than 2 cards over the farm
  const el=document.createElement('div');el.className=`ncard ${o.kind}${o.sev?' sev'+o.sev:''}`;el.setAttribute('role',o.kind==='alert'?'alert':'status');
  el.innerHTML=`<span class="nIco" aria-hidden="true">${esc(o.icon)}</span><div class="nTxt"><small>${esc(o.small)}</small><b>${esc(o.title)}</b><span>${esc(o.sub)}</span></div><button aria-label="Dismiss">×</button>`;
  const kill=()=>{if(!el.isConnected)return;el.classList.add('out');setTimeout(()=>el.remove(),220)};
  el.querySelector('button').addEventListener('click',e=>{e.stopPropagation();kill()});
  el.addEventListener('click',()=>{kill();if(o.tap)o.tap()});
  box.append(el);setTimeout(kill,o.ms||6000);return el;
}
const hungryAnts=()=>(summary()||{}).hungry||0;
const crackCh=()=>sim.CH.find(h=>h.stress>.3);
export const ALERTS=[
  {id:'outbreak',sev:2,cd:240,on:c=>c.outbreak,off:c=>!c.outbreak,title:'Disease outbreak',
    sub:()=>`${Math.round(sim.col.disease*100)}% of the nest is sick. Corpses left lying and an overfull midden spread it.`},
  {id:'flood',sev:2,cd:180,log:1,on:c=>c.flood>=6||(!c.plugged&&wEnt()>.5),off:c=>c.flood<2&&wEnt()<.1,title:'The nest is flooding',
    sub:()=>'Rain is pouring down the entrance shaft. Brood left lying in water drowns.'},
  {id:'starve',sev:2,cd:180,log:1,on:c=>c.food<1&&hungryAnts()>=3,off:c=>c.food>5,title:'The colony is starving',
    sub:()=>`The ${leafy()?'fungus garden':'granary'} is empty and workers are weakening. Drop ${leafy()?'leaves':'seeds'} or berries near the nest.`},
  {id:'queen',sev:2,cd:300,log:1,on:c=>c.season!=='Winter'&&antsN()>=10&&sim.simT-glEggT>60&&sim.brood.length<63*sim.SC*popB()**2,off:()=>!!(summary()||{}).eggs,title:'The queen has stopped laying',
    sub:()=>{const q=sim.col.queen;return q.energy<=.15?'She is exhausted: nurses need food in the granary to feed her.':sim.col.food<=2?'The food stores are empty, so she can’t lay.':sim.col.disease>.5?'Disease is sapping her strength.':sim.cham[q.cy*sim.W+q.cx]!==CQ?'She has been driven out of the Queen chamber.':'The colony can’t support more brood right now.'}},
  {id:'crack',sev:2,cd:240,log:1,on:()=>!!crackCh(),off:()=>!sim.CH.some(h=>h.stress>.15),title:'A ceiling is cracking',
    sub:()=>{const h=crackCh();return `${h&&h.name?h.name+': w':'W'}ide rooms in dry soil fall in. Rain or a Rainburst dampens the soil; roots hold it up.`}},
  {id:'raid',sev:2,cd:60,on:()=>!!sim.rival.raidOn,off:()=>!sim.rival.raidOn,title:'Rival raid incoming',
    sub:()=>`${sim.rival.raidOn?sim.rival.raidOn.n:'Many'} rivals are marching on your nest. Soldiers will meet them at the entrance.`},
  {id:'plug',sev:1,cd:300,on:c=>c.plugged,off:c=>!c.plugged,title:'Entrance plugged',
    sub:()=>'Workers sealed it against the rain. Foragers wait inside until it dries.'},
  {id:'heat',sev:1,cd:400,on:c=>c.heat,off:c=>!c.heat,title:'Midday heat',
    sub:()=>`${fmtDeg(sim.col.temp)} on the sand: foragers shelter underground until it cools.`},
  {id:'wither',sev:1,cd:300,on:c=>c.species==='leafcutter'&&c.wither,off:c=>!c.wither,title:'Fungus garden withering',
    sub:()=>'Keep the soil damp and the midden from overflowing.'}
];
export function checkAlerts(){
  if((summary()||{}).eggs)glEggT=sim.simT;
  const now=performance.now();
  for(const a of ALERTS){
    const st=glAl[a.id]||(glAl[a.id]={on:false,t:-1e9,r:-1e9});
    if(st.on){if(a.off(sim.col))st.on=false;continue}
    if(!a.on(sim.col))continue;
    st.on=true;
    if(sim.simT-st.t<a.cd||now-st.r<30000)continue;   // debounce: in sim time (so 16x doesn't repeat it) and in real time
    st.t=sim.simT;st.r=now;raiseAlert(a);
  }
}
export function raiseAlert(a){
  const sub=a.sub();let slowed=false;
  if(a.sev>1&&S.autoSlow&&!page.paused&&S.speed>=8){setSpeed(2);slowed=true}
  noteCard({kind:'alert',sev:a.sev,icon:'!',small:a.sev>1?(slowed?'Alert · slowed to 2×':'Alert'):'Heads up',title:a.title,sub,ms:a.sev>1?9000:6000,tap:()=>{if($('#stats').hidden)$('#statsBtn').click()}});
  AudioManager.play('warning',{force:true});buzz(a.sev>1?[40,60,40]:20);
  if(a.log)logEvent(a.title);
  if($('#stats').hidden)$('#statsBtn').classList.add('alerted');
}
const autoSlowBtn=$('#autoSlowBtn');
const syncAutoSlow=()=>{autoSlowBtn.textContent=S.autoSlow?'Auto-slow on':'Auto-slow off';autoSlowBtn.setAttribute('aria-pressed',String(S.autoSlow))};
/* ---- tool hint pinned above the dock while a tool is active ---- */
const TOOL_HINT={
  food:()=>foodType===1?'Seeds: tap or drag on the surface. Tap Seeds again for berries.':foodType===4?'Leaves: tap or drag on the surface; leafcutters carry them home to feed the fungus garden. Tap Leaves again for berries.':`Berries (sugar, worth more): tap or drag on the surface. Tap again for ${leafy()?'leaves':'seeds'}.`,
  rock:()=>'Rock: drag to place rocks. Start a stroke on a rock to erase.',
  nudge:()=>page.view!=='S'?'Nudge: tap near ants to release alarm pheromone.':['Nudge: tap near ants to release alarm pheromone. Tap Nudge again for a Trail beacon.',
    'Trail: tap the ground to plant a gold beacon; scouts and foragers head there for 45 s. Tap the beacon to pull it up. Tap Trail again for Rally.',
    'Rally: tap to plant a red banner; soldiers gather to guard that spot for 45 s. Tap the banner to pull it up. Tap Rally again for Nudge.'][nudgeNow()],
  carve:()=>'Carve: drag through soil to dig tunnels by hand.',
  block:()=>'Block: drag across tunnels to cave them in.',
  temp:()=>tempMode>0?'Warm: tap a chamber to warm it. Tap Warm again for cool.':'Cool: tap a chamber to cool it. Tap Cool again for warm.'
};
function syncToolHint(){coachSync();const h=$('#toolHint');if(!page.tool||!TOOL_HINT[page.tool]||coachI>=0){h.hidden=true}else{h.hidden=false;$('#toolHintTxt').textContent=TOOL_HINT[page.tool]()}}   // the coach, while showing, already says what to do
/* ---- first-run coach: three steps that advance when the player does each one ---- */
const COACH=[
  {t:'Flip to Underground',d:'Tap the green Underground button to see the nest in cross-section.',el:()=>'#flip',done:()=>page.view==='U'},
  {t:'Tap an ant',d:'Tap any ant to see what it’s doing. Pinch to zoom in first if they’re small.',el:()=>null,done:()=>!!insp},
  {get t(){return leafy()?'Drop some leaves':'Drop some seeds'},get d(){return `Flip back to the Surface, pick ${leafy()?'Leaves':'Seeds'}, then tap the ground near the nest.`},el:()=>page.view==='U'?'#flip':page.tool!=='food'?'[data-tool="food"]':null,done:()=>glSeeded}
];
let coachI=-1,coachEl=null;
const coachSeen=()=>{try{return localStorage.getItem('antsim-coach')==='done'}catch(e){return false}};
export function coachStart(force){if(!force&&coachSeen())return false;coachI=0;glSeeded=false;if(force&&page.view==='U')coachI=1;coachSync();return true}
function coachEnd(skipped){coachI=-1;try{localStorage.setItem('antsim-coach','done')}catch(e){}coachSync();syncToolHint();if(!skipped){toast('Nice! Your colony’s goals are under the trophy button');$('#goalsBtn').classList.add('coachPulse');setTimeout(()=>$('#goalsBtn').classList.remove('coachPulse'),5000)}}
function coachSync(){
  const box=$('#coach');if(coachEl){coachEl.classList.remove('coachPulse');coachEl=null}
  if(coachI<0){box.hidden=true;return}
  while(coachI<COACH.length&&COACH[coachI].done()){coachI++;glSeeded=false}
  if(coachI>=COACH.length){coachEnd(false);return}
  const s=COACH[coachI];box.hidden=false;
  $('#coachStep').textContent=`Getting started · ${coachI+1} of ${COACH.length}`;
  $('#coachDots').innerHTML=COACH.map((_,i)=>`<i class="${i<=coachI?'on':''}"></i>`).join('');
  $('#coachTxt').innerHTML=`<b>${esc(s.t)}</b>${esc(s.d)}`;
  const sel=s.el();if(sel){coachEl=document.querySelector(sel);if(coachEl)coachEl.classList.add('coachPulse')}
}
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
$('#goalsBtn').addEventListener('click',openGoals);
$('#goalsClose').addEventListener('click',()=>{$('#goalsDlg').hidden=true});
/* ---- alerts: bad news gets a banner, a sound, a red dot on Stats, and (sev 2, at 8x+) an automatic slow-down ---- */
if(typeof S.autoSlow!=='boolean')S.autoSlow=true;
$('#statsBtn').addEventListener('click',()=>{if(!$('#stats').hidden){$('#statsBtn').classList.remove('alerted');statsKey()}});
autoSlowBtn.addEventListener('click',()=>{S.autoSlow=!S.autoSlow;saveS();syncAutoSlow()});
syncAutoSlow();
toolBtns.forEach(b=>b.addEventListener('click',syncToolHint));
$('#flip').addEventListener('click',syncToolHint);   // flipping can switch the active tool off
$('#toolDone').addEventListener('click',()=>{page.tool=null;toolBtns.forEach(x=>x.setAttribute('aria-pressed','false'));syncToolHint()});
/* the toast sits above whatever is pinned at the bottom */
new ResizeObserver(()=>{const h=$('#pinBox').offsetHeight;$('#toast').style.bottom=h?`${62+h+8}px`:''}).observe($('#pinBox'));
cv.addEventListener('pointerdown',()=>{if(page.split&&page.tool)setTimeout(syncToolHint,0)});   // v1.7 split view: touching the other half changes the tools
cv.addEventListener('pointerdown',()=>{if(coachI===2&&page.tool==='food'&&page.view==='S'){glSeeded=true;setTimeout(coachSync,50)}});
setInterval(()=>{if(coachI>=0)coachSync()},300);
$('#coachSkip').addEventListener('click',()=>coachEnd(true));
$('#coachAgain').addEventListener('click',()=>{$('#sheet').classList.remove('open');$('#handle').setAttribute('aria-expanded','false');coachStart(true)});
setInterval(syncGoalsBtn,1000);
}
