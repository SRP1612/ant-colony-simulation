/* The colony inspector: what a tapped ant or creature is and is doing. */
import {inspectRows,inspectTarget} from '../bridge.js';
import {$,esc} from './dom.js';
import {syncJump} from './hud.js';
/* ===================== colony inspector ===================== */
export let insp=null,inspFollow=true;
let inspGone=0;
export function openInsp(o){insp=o;inspGone=0;inspectTarget(o);$('#insp').hidden=false;$('#stats').hidden=true;$('#statsBtn').setAttribute('aria-expanded','false');updInsp();syncJump()}
export function closeInsp(){insp=null;inspectTarget(null);const el=document.getElementById('insp');if(el)el.hidden=true;if(typeof syncJump==='function'&&document.getElementById('jump'))syncJump()}
function updInsp(){
  if(!insp)return;
  const info=inspectRows(insp);if(!info)return;   // the worker's answer is on its way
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
