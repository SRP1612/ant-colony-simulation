/* The colony inspector: what a tapped ant or creature is and is doing. */
import {inspectRows,inspectTarget} from '../bridge.js';
import {$,esc} from './dom.js';
import {syncJump} from './hud.js';
import {sim} from '../sim/state.js';
import {PROPS,shadeAt} from '../world/props.js';
import {FD,fossilName,GONE,UG,ugCentre} from '../world/underground.js';
import {G} from '../config.js';
/* v1.4: terrain props are inspected on the page, from its copy of the prop list (the worker resends the list when it
   changes, as new objects, so a held prop is matched by kind and place). It reads as gone once the prop is removed. */
const findProp=p=>(sim.props||[]).find(q=>q===p||(q.k===p.k&&q.x===p.x&&q.y===p.y));
export const propInspObj=p=>({kind:'prop',p,L:'S',get x(){return p.x},get y(){return p.y},get dead(){return !findProp(p)||!!(findProp(p).gone)}});
function propInsp(o){
  const p=findProp(o.p)||o.p,P=PROPS[p.k]||{},rows=[['What',P.what||''],['Ants',P.eff||'']];
  if(p.k==='mushrooms')rows.push(['State',p.t==null?'Fresh: the ground here stays damp':p.t<25?'Fading':'Fresh after the rain']);
  if(p.k==='grass_tuft'||p.k==='leaf_litter')rows.push(['Season',p.k==='leaf_litter'?(p.d?'Fresh fall':'Old litter'):p.f>=2?'Dry':'Green']);
  if(P.shade){const s=shadeAt(p.x,p.y);if(s>0)rows.push(['Shade',`${Math.round(s*100)}% cooler in the heat`])}
  rows.push(['Where','Surface']);
  return{title:P.name||p.k,rows,gone:o.dead?'Gone':''};
}
/* v1.5: buried things (underground view), inspected on the page from its copy of sim.ug (states arrive from the worker) */
const ugLive=it=>(sim.ug&&sim.ug[it.id]&&sim.ug[it.id].k===it.k&&sim.ug[it.id].x===it.x&&sim.ug[it.id].y===it.y)?sim.ug[it.id]:null;
export const ugInspObj=it=>({kind:'ug',it,L:'U',get x(){return ugCentre(it).x},get y(){return ugCentre(it).y},get dead(){const l=ugLive(it);return !l||!!(l.st&GONE)}});
function ugInsp(o){
  const it=ugLive(o.it)||o.it,U=UG[it.k]||{},rows=[['What',U.what||''],['Ants',U.eff||'']];
  if(it.k==='fossil')rows.push(['Find',it.st&FD?'Unearthed: a find for the colony':'Glimpsed through the soil: not reached yet']);
  if(it.k==='grub')rows.push(['State',it.st&FD?'Carried off as meat':'Curled up asleep: diggers will reach it soon']);
  if(it.k==='root_mass'||it.k==='clay'){let n=0,d=0;for(let y=0;y<U.h;y++)for(let x=0;x<U.w;x++){const j=(it.y+y)*sim.W+it.x+x;n++;if(sim.soil&&sim.soil[j]===0)d++}if(d)rows.push(['Dug',`${Math.round(d/n*100)}% tunnelled through`])}
  rows.push(['Depth',`${Math.round((it.y+U.h/2-G)/(sim.H-G)*100)}% of the way down`],['Where','Underground']);
  return{title:it.k==='fossil'?fossilName(it):U.name||it.k,rows,gone:o.dead?'Gone':''};
}
/* ===================== colony inspector ===================== */
export let insp=null,inspFollow=true;
let inspGone=0;
export function openInsp(o){insp=o;inspGone=0;inspectTarget(o);$('#insp').hidden=false;$('#stats').hidden=true;$('#statsBtn').setAttribute('aria-expanded','false');updInsp();syncJump()}
export function closeInsp(){insp=null;inspectTarget(null);const el=document.getElementById('insp');if(el)el.hidden=true;if(typeof syncJump==='function'&&document.getElementById('jump'))syncJump()}
function updInsp(){
  if(!insp)return;
  const info=insp.kind==='prop'?propInsp(insp):insp.kind==='ug'?ugInsp(insp):inspectRows(insp);if(!info)return;   // the worker's answer is on its way
  if(info.gone&&!inspGone)inspGone=performance.now();
  if(inspGone&&performance.now()-inspGone>4000){closeInsp();return}
  $('#inspTitle').textContent=info.title;
  $('#inspBody').innerHTML=info.rows.map(r=>`<div class="r"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('');
}
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
$('#inspClose').addEventListener('click',closeInsp);
$('#inspFollow').addEventListener('click',e=>{inspFollow=!inspFollow;e.currentTarget.setAttribute('aria-pressed',String(inspFollow))});
setInterval(updInsp,250);
}
