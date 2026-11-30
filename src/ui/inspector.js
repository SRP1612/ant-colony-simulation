/* The colony inspector: what a tapped ant or creature is and is doing. v1.7: chambers (role and size controls), the
   rival nest (March on rival) and honeypot repletes are inspected on the page. */
import {cmd,inspectRows,inspectTarget,mode,summary,temps} from '../bridge.js';
import {$,esc} from './dom.js';
import {syncJump} from './hud.js';
import {sim} from '../sim/state.js';
import {PROPS,shadeAt} from '../world/props.js';
import {FD,fossilName,GONE,UG,ugCentre} from '../world/underground.js';
import {G} from '../config.js';
import {fmtDeg} from '../util/units.js';
import {toast} from './hud.js';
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
/* v1.7: a chamber (underground): what it holds and how it stands, with buttons to give it a job or hold its size */
const ROLE_NAME={queen:'Queen chamber',granary:'Granary',nursery:'Nursery',midden:'Midden',spare:'Spare room'};
const leafy=()=>!!(sim.col&&sim.col.species==='leafcutter');
const roleName=r=>r==='granary'&&leafy()?'Fungus garden':ROLE_NAME[r]||(r?r:'Unassigned');
export const chamberInspObj=c=>({kind:'chamber',chId:c,id:c,L:'U',get x(){const h=sim.CH[c];return h?h.cx+.5:0},get y(){const h=sim.CH[c];return h?h.cy+.5:0},get dead(){const h=sim.CH&&sim.CH[c];return !h||!h.cells.length}});
function chamberInsp(o){
  const c=o.chId,h=sim.CH[c];if(!h)return{title:'Chamber',rows:[['State','Filled in']],gone:'Gone'};
  const role=c===0?'queen':h.role,st=h.stress||0,t=temps()[c];
  const rows=[['Role',roleName(role)],['Size',`${h.cells.length} cells${h.locked?' · held at this size':''}`]];
  if(Number.isFinite(t))rows.push(['Temperature',fmtDeg(t)]);
  rows.push(['Ceiling',st>.3?`Cracking (${Math.round(st*100)}% stress)`:st>.02?`Under stress (${Math.round(st*100)}%)`:'Stable']);
  const inCh=o2=>{const x=o2.x|0,y=o2.y|0;return sim.cham&&sim.cham[y*sim.W+x]===c};
  if(role==='granary')rows.push([leafy()?'Garden stores':'Colony stores',`${(sim.col.food||0).toFixed(1)} food${leafy()?` · garden ${Math.round((sim.col.garden||0)*100)}%`:''}`]);
  if(role==='midden'){const sm=summary();rows.push(['Waste',`${Math.round(sim.col.midden||0)}${sm&&sm.capM?` / ${sm.capM}`:''}`])}
  if(role==='nursery'||role==='queen'){const b=(sim.brood||[]).filter(inCh);if(b.length||role==='nursery')rows.push(['Brood here',`${b.filter(x=>x.stage===0).length} eggs · ${b.filter(x=>x.stage===1).length} larvae · ${b.filter(x=>x.stage===2).length} pupae`])}
  const rp=(sim.repletes||[]).filter(r=>r.ch===c);if(rp.length)rows.push(['Repletes',`${rp.length} hanging · ${rp.reduce((s,r)=>s+(r.amt||0),0).toFixed(0)} nectar`]);
  const ctl=c>0&&!h.pending&&h.cells.length>=4?{key:`ch${c}|${h.role}|${!!h.locked}|${leafy()}`,html:
    `<div class="seg" role="group" aria-label="Chamber job">${['granary','nursery','midden','spare'].map(r=>`<button data-act="role" data-v="${r}" aria-pressed="${h.role===r}">${esc(r==='granary'&&leafy()?'Garden':r==='spare'?'Spare':ROLE_NAME[r])}</button>`).join('')}</div>`
    +`<button data-act="lock" aria-pressed="${!!h.locked}">${h.locked?'Allow widening':'Hold size'}</button>`
    +`<small>${h.locked?'Excavators leave this room at its size.':'Give the room a job, or stop the diggers widening it.'}</small>`}:null;
  return{title:h.name||roleName(role),rows,ctl,gone:h.cells.length?'':'Filled in'};
}
/* v1.7: the rival nest (tap its crater): how strong it is, and an order to march on it */
export const rivalInspObj=()=>({kind:'rival_nest',id:0,L:'S',get x(){return sim.rival.x+.5},get y(){return sim.rival.y+.5},dead:false});
function rivalInsp(){
  const r=sim.rival,c=sim.col,rows=[];
  if(r.defeated)rows.push(['Status',`Defeated · a new rival in ${Math.max(0,Math.ceil(r.peaceT||0))} s`]);
  else rows.push(['Population',`${r.pop}`],['Strength',`${Math.round(r.pop*(.5+r.morale))}`],['Morale',`${Math.round(r.morale*100)}%`],['Food',`${(r.food||0).toFixed(0)}`]);
  rows.push(['Raids on you',`${r.raids}${r.raidOn?' · under attack now':''}`],['Your raids',`${c.raidsOut||0} · ${c.raidKills||0} kills · looted ${(c.loot||0).toFixed(0)}${c.raid?' · marching now':''}`],['Where','Surface']);
  const busy=!!c.raid,off=r.defeated||busy;
  return{title:'Rival colony',rows,gone:'',ctl:{key:`rv|${!!r.defeated}|${busy}`,html:
    `<button class="go" data-act="raid"${off?' disabled':''}>${busy?'Raid under way':r.defeated?'Nothing left to raid':'March on rival'}</button>`
    +`<small>Sends your healthy soldiers (4 or more) to raid the rival nest for food. Not in winter or heavy rain.</small>`}};
}
/* v1.7: a honeypot replete hanging from a chamber ceiling (the page's copy of sim.repletes, matched by id) */
const repLive=r=>(sim.repletes||[]).find(q=>q===r||q.id===r.id)||null;
export const repleteInspObj=r=>({kind:'replete',id:r.id,L:'U',get x(){const l=repLive(r)||r;return l.x+.5},get y(){const l=repLive(r)||r;return l.y+.5},get dead(){return !repLive(r)}});
function repleteInsp(o){
  const lv=repLive(o)||{},amt=lv.amt??0,max=lv.max||8,h=sim.CH&&sim.CH[lv.ch];
  return{title:'Honeypot replete',rows:[['Stored nectar',`${(+amt).toFixed(1)} of ${max}`],['Fullness',`${Math.round(amt/max*100)}%`],['Chamber',h&&h.name||'—'],['Where','Underground']],gone:o.dead?'Burst':''};
}
/* ===================== colony inspector ===================== */
export let insp=null,inspFollow=true;
let inspGone=0,openedAt=0;
export function openInsp(o){insp=o;inspGone=0;openedAt=performance.now();inspectTarget(o);$('#insp').hidden=false;$('#stats').hidden=true;$('#statsBtn').setAttribute('aria-expanded','false');updInsp();syncJump()}
export function closeInsp(){insp=null;inspectTarget(null);const el=document.getElementById('insp');if(el)el.hidden=true;if(typeof syncJump==='function'&&document.getElementById('jump'))syncJump()}
const PAGE_KIND={prop:propInsp,ug:ugInsp,chamber:chamberInsp,rival_nest:rivalInsp,replete:repleteInsp};
let ctlKey='';
function updInsp(){
  if(!insp)return;
  const info=PAGE_KIND[insp.kind]?PAGE_KIND[insp.kind](insp):inspectRows(insp);if(!info)return;   // the worker's answer is on its way
  if(info.gone&&!inspGone)inspGone=performance.now();
  if(inspGone&&performance.now()-inspGone>4000){closeInsp();return}
  $('#inspTitle').textContent=info.title;
  /* the rows refresh 4 times a second; the buttons only when what they show changes, so a tap never lands on a rebuilt button */
  const body=$('#inspBody');let rowsEl=body.querySelector('.irows'),ctlEl=body.querySelector('.ictl');
  if(!rowsEl){body.textContent='';rowsEl=document.createElement('div');rowsEl.className='irows';ctlEl=document.createElement('div');ctlEl.className='ictl';body.append(rowsEl,ctlEl);ctlKey=''}
  const h=info.rows.map(r=>`<div class="r"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('');
  if(rowsEl.innerHTML!==h)rowsEl.innerHTML=h;
  const key=info.ctl?info.ctl.key:'';
  if(key!==ctlKey){ctlKey=key;ctlEl.innerHTML=info.ctl?info.ctl.html:'';ctlEl.hidden=!info.ctl}
}
/* the inspector's buttons (chamber job and size, March on rival) */
function inspAct(e){
  const b=e.target.closest('button[data-act]');if(!b||!insp||b.disabled)return;
  const act=b.dataset.act;
  if(insp.kind==='chamber'){
    const c=insp.chId,h=sim.CH[c];if(!h)return;
    if(act==='role'){const r=b.dataset.v;if(r===h.role)return;const ok=cmd('setChamberRole',c,r);if(mode.worker&&(!['granary','nursery','midden'].includes(h.role)||(sim.CH||[]).filter(x=>x.role===h.role&&x.cells.length).length>1))h.role=r;else if(!mode.worker&&!ok)return}   // the worker's chamber list catches up a moment later
    if(act==='lock'){cmd('toggleChamberLock',c);if(mode.worker)h.locked=!h.locked}
  }
  if(insp.kind==='rival_nest'&&act==='raid')cmd('orderRaid');
  updInsp();
}
/* the camera stops following while a picture is taken (hud.js, the postcard) */
export function setFollow(v){inspFollow=!!v;const b=document.getElementById('inspFollow');if(b)b.setAttribute('aria-pressed',String(inspFollow))}
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
$('#insp').addEventListener('click',e=>{if(e.isTrusted&&performance.now()-openedAt<60){e.stopPropagation();e.preventDefault()}},true);
$('#inspClose').addEventListener('click',closeInsp);
$('#inspFollow').addEventListener('click',()=>setFollow(!inspFollow));
$('#inspBody').addEventListener('click',inspAct);
setInterval(updInsp,250);
}
