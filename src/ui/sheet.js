/* Controls sheet: sliders, reset, map size, seasons, sound settings, haptics and predator switches; v1.7 Sandbox lab. */
import {AudioManager} from '../audio.js';
import {MAPS,S,saveS} from '../config.js';
import {cmd,log as logEvent} from '../bridge.js';
import {cams} from '../render/camera.js';
import {sim} from '../sim/state.js';
import {$} from './dom.js';
import {buzz,toast} from './hud.js';
import {drawPreview} from './pack.js';
import {activeSlot,setActive,slotMeta} from './slots.js';
import {clamp} from '../util/math.js';
const SLIDERS=[['sFood','foodRate','vFood'],['sDecay','decay','vDecay'],['sRain','moist','vRain'],['sAggr','aggr','vAggr']];
export function syncSliders(){for(const [id,key,vid] of SLIDERS){$('#'+id).value=S[key];$('#'+vid).textContent=S[key]+'%'}}
let resetArm=0;
const mapBtns=[...document.querySelectorAll('#mapSeg button')];
let mapArm=null;
export const syncMap=()=>mapBtns.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===S.map)));
const seasonBtns=[...document.querySelectorAll('#seasonSeg button')];
export const syncSeason=()=>seasonBtns.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===S.season)));
const sndSel=$('#sndSel');
export const sndBtn=$('#sndToggle');
export const setSound=v=>{S.sound=v;AudioManager.mute(!v);sndBtn.textContent=v?'Sound on':'Sound off';sndBtn.setAttribute('aria-pressed',String(v));if(v)AudioManager.unlock();saveS()};
const hapBtn=$('#hapticBtn');
export const syncHaptic=()=>{hapBtn.textContent=S.haptics?'Haptics on':'Haptics off';hapBtn.setAttribute('aria-pressed',String(S.haptics))};
/* ===================== v1.3 content: Predators switch and test hooks ===================== */
/* ===================== v1.7 Sandbox lab: keeper experiments (the sim marks the colony (Sandbox)) ===================== */
const LAB={workers:'+20 ants',meat:'Meat dropped',beetle:'A beetle wanders in',spider:'A wolf spider arrives',worm:'An earthworm burrows in',pasture:'An aphid patch settles',pit:'An antlion digs a pit',clear_rain:'The storm clears'};
function labAct(act){
  const was=!!(sim.col&&sim.col.sandbox),c=cams.S;   // things appear where the surface view is looking
  cmd('sandbox',act,c.px||sim.W/2,c.py||sim.H/2);AudioManager.play('place');buzz(10);
  toast(was?`Sandbox: ${LAB[act]}`:`Sandbox: ${LAB[act]}. This colony is now marked (Sandbox) in Stats`);
}
const predBtn=$('#predBtn');export const syncPred=()=>{predBtn.textContent=S.predators?'Predators on':'Predators off';predBtn.setAttribute('aria-pressed',String(!!S.predators))};
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
for(const [id,key,vid] of SLIDERS){
  const el=$('#'+id),out=$('#'+vid);el.value=S[key];
  const upd=()=>{S[key]=+el.value;out.textContent=el.value+'%';saveS()};el.addEventListener('input',upd);upd();
}
$('#reset').addEventListener('click',e=>{const b=e.currentTarget;if(Date.now()<resetArm){const was=activeSlot&&slotMeta[activeSlot]?slotMeta[activeSlot].name:null;setActive(null); cmd('init',sim.col.preset);logEvent('Colony re-founded');resetArm=0;b.textContent='Reset colony';toast(was?`New colony founded. ${was} is still saved; open Colonies to keep this one`:'New colony founded')}else{resetArm=Date.now()+3000;b.textContent='Tap again to reset';setTimeout(()=>{if(Date.now()>=resetArm)b.textContent='Reset colony'},3100)}});
seasonBtns.forEach(b=>b.addEventListener('click',()=>{S.season=b.dataset.v;saveS();syncSeason();toast(S.season==='auto'?'Seasons cycle on their own (a year is about 9 sim minutes)':`Season held at ${S.season}`)}));
mapBtns.forEach(b=>b.addEventListener('click',()=>{
  const v=b.dataset.v;if(v===S.map){toast(`Already on the ${MAPS[v].name} map`);return}
  if(mapArm&&mapArm.v===v&&Date.now()<mapArm.t){S.map=v;saveS();mapArm=null;const was=activeSlot&&slotMeta[activeSlot]?slotMeta[activeSlot].name:null;setActive(null); cmd('init',sim.col.preset);logEvent(`Colony founded on a ${MAPS[v].name} map`);syncMap();toast(was?`New ${MAPS[v].name} colony founded. ${was} is still saved`:`New colony founded on the ${MAPS[v].name} map`)}
  else{mapArm={v,t:Date.now()+3000};toast(`Tap ${MAPS[v].name.split(' ')[0]} again to found a new colony at that size`)}
}));
$('#handle').addEventListener('click',e=>{const o=$('#sheet').classList.toggle('open');e.currentTarget.setAttribute('aria-expanded',String(o));if(o)requestAnimationFrame(drawPreview)});
sndSel.innerHTML=AudioManager.EVENTS.map(e=>`<option value="${e}">${e}</option>`).join('');
$('#sndPlay').addEventListener('click',()=>{AudioManager.unlock();const n=sndSel.value;if(!S.sound)toast('Sound is off');else if(!AudioManager.has(n))toast(`No sound for “${n}” yet`);else AudioManager.play(n,{force:true})});
sndBtn.addEventListener('click',()=>setSound(!S.sound));
AudioManager.mute(!S.sound);
sndBtn.textContent=S.sound?'Sound on':'Sound off';
sndBtn.setAttribute('aria-pressed',String(S.sound));
/* soundscape: master volume and ambience volume (settings S.vol, S.amb, 0..1) */
{if(!(S.vol>=0&&S.vol<=1))S.vol=.7;if(!(S.amb>=0&&S.amb<=1))S.amb=.7;AudioManager.setVolume(S.vol);AudioManager.setAmbience(S.amb);
 for(const [id,key,lbl,set] of [['sVol','vol','vVol',v=>AudioManager.setVolume(v)],['sAmb','amb','vAmb',v=>AudioManager.setAmbience(v)]]){
   const el=$('#'+id),out=$('#'+lbl),show=()=>{out.textContent=Math.round(S[key]*100)+'%'};el.value=Math.round(S[key]*100);show();
   el.addEventListener('input',()=>{S[key]=clamp(el.value/100,0,1);set(S[key]);show()});el.addEventListener('change',saveS)}}
document.addEventListener('pointerdown',()=>{if(S.sound)AudioManager.unlock()},{passive:true});
hapBtn.addEventListener('click',()=>{S.haptics=!S.haptics;saveS();syncHaptic();buzz(10)});
predBtn.addEventListener('click',()=>{S.predators=!S.predators;cmd('setPredators',S.predators);saveS();syncPred();toast(S.predators?'Predators on: spiders and antlion pits can appear':'Predators off: spiders and antlion pits removed');AudioManager.play('place')});
syncPred();
$('#labBtn').addEventListener('click',e=>{const g=$('#labGrid'),o=g.hidden;g.hidden=!o;e.currentTarget.setAttribute('aria-expanded',String(o));e.currentTarget.textContent=o?'Hide sandbox tools':'Open sandbox tools'});
$('#labGrid').addEventListener('click',e=>{const b=e.target.closest('button[data-lab]');if(b)labAct(b.dataset.lab)});
}
