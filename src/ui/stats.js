/* The Stats panel: key numbers, the full table, sparklines, telemetry text. */
import {MAPS,ROMAN,S,YEAR} from '../config.js';
import {fps} from '../main.js';
import {capOf} from '../sim/fields.js';
import {BIO,sim,SPC} from '../sim/state.js';
import {$,esc} from './dom.js';
import {glAl} from './goals.js';
import {activeSlot,slotMeta} from './slots.js';
import {clamp,TAU} from '../util/math.js';
import {page} from '../view.js';
function predStats(){
  if(!S.predators)return[['Predators','off (Controls)']];
  return[['Spiders',`${sim.col.spidersSeen} seen · ${sim.col.spiders} killed · ${sim.col.spidersDriven} driven off · ${sim.col.spiderKills} ants taken${sim.spiders.length?` · ${sim.spiders.length} hunting now`:''}${sim.webs.length?` · ${sim.webs.length} webs (${sim.col.webbed} snags)`:''}`],
    ['Antlion pits',`${sim.pits.length} on the map · caught ${sim.col.pitCatches} · ${sim.col.pitEscapes} escaped · ${sim.col.pitsFilled} filled in`]];
}
/* ===================== stats ===================== */
export let statsText='';
export const fmtT=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
export function stats(fps){
  const c={queen:0,nurse:0,excavator:0,forager:0,scout:0,soldier:0,alate:0};for(const a of sim.ants)c[a.role]++;
  const bs=[0,0,0];for(const b of sim.brood)bs[b.stage]++;
  const capG=capOf('granary')*5,capM=capOf('midden')*2,surf=sim.ants.filter(a=>a.L==='S').length,rc=r=>sim.CH.filter(h=>h.role===r&&h.cells.length).length;
  const lag=!page.paused&&page.simRate<S.speed*.85?` (running at about ${page.simRate.toFixed(1)}×)`:'';
  const rows=[
    ['Colony',activeSlot&&slotMeta[activeSlot]?`${slotMeta[activeSlot].name} · ${sim.col.scenario}`:`unsaved · ${sim.col.scenario}`],
    ['Species',SPC().name],['Biome',BIO().name+(sim.col.heat?' · noon heat, foragers sheltering':'')],
    ['Map',`${MAPS[S.map].name} · ${sim.W}×${sim.H}`],
    ['Season',`${sim.col.season}${S.season==='auto'?` · year ${Math.floor(sim.col.yearT/YEAR)+1}`:' (fixed)'}`],
    ['Population',`${sim.ants.length} (${surf} on surface)`],
    ['Queen',`laying ${sim.col.food>2&&sim.col.queen.energy>.15?'yes':'no'} · energy ${Math.round(sim.col.queen.energy*100)}% · fed by nurses ${sim.col.fed}×`],
    ['Nurses',c.nurse],['Excavators',c.excavator],['Foragers',c.forager],['Scouts',c.scout],['Soldiers',c.soldier],
    ['Food stored',`${sim.col.food.toFixed(1)} / ${capG}`+(sim.col.species==='leafcutter'?` · ${sim.col.leaf.toFixed(1)} leaves`:'')],
    ...(sim.col.species==='leafcutter'?[['Fungus garden',`health ${Math.round(sim.col.garden*100)}%${sim.col.wither?' (withering)':''} · grew ${sim.col.gardenMade.toFixed(0)} food from ${sim.col.leafIn.toFixed(0)} leaves`]]:[]),['Food brought in',sim.col.foodIn.toFixed(0)],
    ['Brood',`${bs[0]} eggs · ${bs[1]} larvae · ${bs[2]} pupae`],
    ['Brood chamber',sim.CH[sim.col.pref].name],
    ['Tunnels',`${sim.col.tunnels} · ${sim.CH.filter(h=>h.cells.length>=4).length} chambers (${rc('granary')} granary, ${rc('nursery')} nursery, ${rc('midden')} midden${rc('spare')?`, ${rc('spare')} spare`:''})`],
    ['Shaft widened',`${sim.col.widened} cells`],
    ['Cave-ins',`${sim.col.bypasses} bypasses dug${sim.col.trapped?` · ${sim.col.trapped} ants were trapped`:''} · ${sim.col.handCarved} cells hand-carved`],
    ['Digging',sim.digT>=0?'active':'idle'],
    ['Midden',`${Math.round(sim.col.midden)} / ${capM} · ${sim.corpses.length} uncollected`],
    ['Disease',`${Math.round(sim.col.disease*100)}%`],
    ['Surface',`${sim.col.temp.toFixed(0)}°C · rain ${Math.round(sim.col.rain*100)}%`],
    ['Entrance',sim.col.plugged?'plugged':sim.col.wantPlug?`plugging ${Math.round(sim.col.plugP*100)}%`:'open'],
    ['Flooded cells',sim.col.flood],
    ['Soil moisture',`${Math.round(sim.col.soilM*100)}%${sim.col.soilM<.15?' · dry: wide ceilings can fall in':''}`],
    ['Roots',`${sim.col.roots} root cells · ${sim.uFood.filter(u=>u.k==='honeydew').length} honeydew drips`],
    ['Collapses',`${sim.col.collapses} natural${sim.CH.some(h=>h.stress>.3)?` · ${sim.CH.filter(h=>h.stress>.3).length} ceiling cracking`:''}${sim.digPlan.some(p=>p.rubble)?' · clearing rubble':''}`],
    ['Worms',`${sim.col.worms} eaten${sim.worms.length?` · ${sim.worms.some(w=>w.exposed)?'one in the tunnels now!':'one burrowing nearby'}`:''}`],
    ['Rival ants',sim.rival.defeated?`defeated · new rival in ${Math.max(0,Math.ceil(sim.rival.peaceT))} s${sim.rivals.length?` · ${sim.rivals.length} stragglers`:''}`:`${sim.rivals.length} out · colony of ${sim.rival.pop}`],
    ['Rival strength',sim.rival.defeated?'0':`${Math.round(sim.rival.pop*(.5+sim.rival.morale))} · food ${sim.rival.food.toFixed(0)} · morale ${Math.round(sim.rival.morale*100)}%`],
    ['Raids',`${sim.rival.raids} on you (stole ${sim.col.stolen.toFixed(0)})${sim.rival.raidOn?' · under attack now':''} · ${sim.col.raidsOut} by you (${sim.col.raidKills} kills, looted ${sim.col.loot.toFixed(0)})${sim.col.raid?' · marching now':''} · ${sim.rival.defeats} defeated`],
    ['Rival aggression',`${S.aggr}%`],
    ['Skirmishes',`${sim.rival.skirm} · lost ${sim.rival.lostP} yours / ${sim.rival.lostR} theirs`],
    ['Aphids',`${sim.aphids.length} in ${sim.pastures.length} pastures · honeydew ${sim.col.honey.toFixed(0)}`],
    ['Beetles defeated',`${sim.col.beetles}${sim.beetles.length?' · one on the map now':''}`],
    ...predStats(),   // v1.3
    ['Protein',sim.col.protein>.5?`laying +${Math.round(Math.min(1.5,sim.col.protein/8)*100)}%`:'none'],
    ['Alates',`${sim.col.alatesWait} waiting · ${sim.col.alatesFlown} flown`],
    ['Born / died',`${sim.col.born} / ${sim.col.deaths}`],
    ['Sim time',`${fmtT(sim.simT)} at ${page.paused?'paused':S.speed+'×'}${lag}`],['FPS',fps]
  ];
  if(!$('#stats').hidden)$('#statsBody').innerHTML=rows.map(r=>`<div class="r"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('');
  statsText='Ant colony telemetry\n'+rows.map(r=>`${r[0]}: ${String(r[1]).replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'")}`).join('\n')
    +(sim.events.length?'\nRecent events:\n'+sim.events.slice(-5).map(e=>`${fmtT(e.t)} — ${e.m}`).join('\n'):'');
  if(sim.evDirty){sim.evDirty=false;const ol=$('#evList');ol.textContent='';for(const e of sim.events.slice().reverse()){const li=document.createElement('li'),tm=document.createElement('time');tm.textContent=fmtT(e.t);li.append(tm,document.createTextNode(e.m));ol.append(li)}}
  $('#statsBtn').textContent=`Stats · ${sim.ants.length} ants · food ${sim.col.food.toFixed(0)}`;
  if(!$('#stats').hidden)drawSparks();
}
/* two separate sparklines (different units, so never a shared axis); drag across one to read a value */
let sparkHover=null;
function drawSpark(cvs,key,col2,valEl,fmt){
  const d=Math.min(3,window.devicePixelRatio||1),w=Math.max(10,cvs.clientWidth*d),h=34*d;
  if(cvs.width!==w||cvs.height!==h){cvs.width=w;cvs.height=h}
  const c=cvs.getContext('2d');c.clearRect(0,0,w,h);
  if(sim.hist.length<2){valEl.textContent='collecting…';return}
  let lo=Infinity,hi=-Infinity;for(const p of sim.hist){lo=Math.min(lo,p[key]);hi=Math.max(hi,p[key])}
  if(hi-lo<1){hi+=.5;lo-=.5}
  const X=i=>2*d+i*(w-4*d)/(sim.hist.length-1),Yv=v=>h-3*d-(v-lo)/(hi-lo)*(h-6*d);
  c.strokeStyle='rgba(91,66,48,.9)';c.lineWidth=1;c.beginPath();c.moveTo(0,h-.5);c.lineTo(w,h-.5);c.stroke();
  c.strokeStyle=col2;c.lineWidth=2*d;c.lineJoin='round';c.beginPath();sim.hist.forEach((p,i)=>i?c.lineTo(X(i),Yv(p[key])):c.moveTo(X(i),Yv(p[key])));c.stroke();
  const hi2=sparkHover!=null?Math.min(sim.hist.length-1,sparkHover):sim.hist.length-1,pt=sim.hist[hi2];
  c.fillStyle=col2;c.beginPath();c.arc(X(hi2),Yv(pt[key]),3.5*d,0,TAU);c.fill();
  if(sparkHover!=null){c.strokeStyle='rgba(244,233,216,.5)';c.lineWidth=d;c.beginPath();c.moveTo(X(hi2),0);c.lineTo(X(hi2),h);c.stroke()}
  valEl.textContent=(sparkHover!=null?`at ${fmtT(pt.t)}: `:'now ')+fmt(pt[key])+` · range ${fmt(lo)}–${fmt(hi)}`;
}
function drawSparks(){
  drawSpark($('#spPop'),'p','#93b85c',$('#spPopV'),v=>Math.round(v));
  drawSpark($('#spFood'),'f','#f1c75b',$('#spFoodV'),v=>Math.round(v));
  $('#spFoot').textContent=sim.hist.length>1?`Last ${fmtT(sim.hist[sim.hist.length-1].t-sim.hist[0].t)} of sim time, sampled every 5 s`:'';
}
/* ---- Stats: six key numbers first, each turning red in danger; the full table under More details ---- */
export function statsKey(){
  if(!sim.col||$('#stats').hidden)return;
  const bs=[0,0,0];for(const b of sim.brood)bs[b.stage]++;const nb=bs[0]+bs[1]+bs[2];
  const cap=capOf('granary')*5,surf=sim.ants.reduce((n,a)=>n+(a.L==='S'),0),st=id=>glAl[id]&&glAl[id].on,dis=Math.round(sim.col.disease*100),sm=Math.round(sim.col.soilM*100);
  const T=[
    ['Ants',sim.ants.length,`${surf} outside`,sim.ants.length<12],
    ['Food',Math.round(sim.col.food),st('starve')?'starving':cap?`of ${cap} · ${Math.round(Math.min(1,sim.col.food/cap)*100)}%`:'no granary',sim.col.food<3||st('starve')],
    ['Brood',nb,bs[0]?`${bs[0]} eggs`:'no eggs',(nb===0&&sim.col.season!=='Winter')||st('queen')],
    ['Disease',`${dis}%`,sim.col.outbreak?'outbreak':dis>=15?'rising':'healthy',sim.col.disease>=.25],
    ['Moisture',`${sm}%`,sim.col.soilM<.15?'dry: cracks':sim.col.soilM>.6?'wet':'damp',sim.col.soilM<.15],
    ['Season',sim.col.season,`${S.season==='auto'?'year '+(ROMAN[Math.floor(sim.col.yearT/YEAR)+1]||Math.floor(sim.col.yearT/YEAR)+1):'held'} · ${Math.round(sim.col.temp)}°C`,sim.col.heat]
  ];
  $('#statsKey').innerHTML=T.map(t=>`<div class="kt${t[3]?' bad':''}"><span>${esc(t[0])}</span><b>${esc(t[1])}</b><small>${esc(t[2])}</small></div>`).join('');
}
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
for(const id of ['spPop','spFood']){
  const el=document.getElementById(id);
  const mv=e=>{if(sim.hist.length<2)return;const r=el.getBoundingClientRect();sparkHover=Math.round(clamp((e.clientX-r.left)/r.width,0,1)*(sim.hist.length-1));drawSparks()};
  el.addEventListener('pointerdown',mv);el.addEventListener('pointermove',mv);
  el.addEventListener('pointerleave',()=>{sparkHover=null;drawSparks()});el.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse'){sparkHover=null;drawSparks()}});
}
setInterval(statsKey,500);
$('#statsMoreBtn').addEventListener('click',e=>{const m=$('#statsMore');m.hidden=!m.hidden;e.currentTarget.setAttribute('aria-expanded',String(!m.hidden));e.currentTarget.textContent=m.hidden?'More details':'Fewer details';if(!m.hidden){stats(fps)}});
}
