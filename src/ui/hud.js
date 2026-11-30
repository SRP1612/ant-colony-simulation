/* HUD: toasts, haptics, speed, the view flip, mute, photo mode, snapshot, chamber jump. */
import {AudioManager} from '../audio.js';
import {S,saveS} from '../config.js';
import {fps} from '../main.js';
import {cams,resetCam,updateFit} from '../render/camera.js';
import {sim} from '../sim/state.js';
import {$,cv} from './dom.js';
import {setSound,sndBtn} from './sheet.js';
import {activeSlot,offerFile,slotMeta} from './slots.js';
import {stats,statsText} from './stats.js';
import {syncDock} from './tools.js';
import {page} from '../view.js';
export function buzz(ms){if(!S.haptics)return;try{const ua=navigator.userActivation;if(navigator.vibrate&&(!ua||ua.hasBeenActive))navigator.vibrate(ms)}catch(e){}}
/* ===================== UI ===================== */
let toastT=0;
/* messages queue up instead of overwriting each other (at 16x several can arrive in one second); repeats are dropped */
const toastQ=[];
let toastOn=false;
export function toast(msg){if(toastQ.includes(msg)||(toastOn&&$('#toast').textContent===msg))return;toastQ.push(msg);if(toastQ.length>4)toastQ.splice(0,toastQ.length-4);if(!toastOn)nextToast()}
function nextToast(){const t=$('#toast'),m=toastQ.shift();if(m===undefined){toastOn=false;t.classList.remove('on');return}toastOn=true;t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(nextToast,toastQ.length?1700:2600)}
/* speed: drawer segment, HUD pill and pause button share one state */
const speedBtns=[...document.querySelectorAll('#speed button')],hudBtns=[...document.querySelectorAll('#speedBar button')],speedBtn=$('#speedBtn'),speedBar=$('#speedBar');
export function syncSpeed(){
  speedBtns.forEach(b=>b.setAttribute('aria-pressed',String(!page.paused&&+b.dataset.v===S.speed)));
  hudBtns.forEach(b=>{const v=+b.dataset.v;b.setAttribute('aria-pressed',String(v===0?page.paused:!page.paused&&v===S.speed))});
  speedBtn.textContent=page.paused?'Paused':S.speed+'×';speedBtn.classList.toggle('paused',page.paused);
  const pb=$('#pause');pb.textContent=page.paused?'Resume':'Pause';pb.setAttribute('aria-pressed',String(page.paused));
}
export function setSpeed(v){if(v===0)page.paused=true;else{S.speed=v;page.paused=false;saveS()}syncSpeed();AudioManager.play('speed')}
const closeBar=()=>{speedBar.hidden=true;speedBtn.setAttribute('aria-expanded','false')};
/* ===================== HUD: mute, photo mode, snapshot, chamber jump ===================== */
export function syncMute(){const on=S.sound;$('#muteBtn').setAttribute('aria-pressed',String(!on));$('#muteBtn').setAttribute('aria-label',on?'Mute sound':'Unmute sound');
  $('#muteIcon').innerHTML='<rect x="0" y="3" width="2" height="2" fill="currentColor"/><rect x="2" y="2" width="1" height="4" fill="currentColor"/><rect x="3" y="1" width="1" height="6" fill="currentColor"/>'+(on?'<rect x="5" y="2" width="1" height="4" fill="currentColor"/><rect x="7" y="1" width="1" height="6" fill="currentColor"/>':'<rect x="5" y="2" width="1" height="1" fill="currentColor"/><rect x="6" y="3" width="1" height="2" fill="currentColor"/><rect x="7" y="2" width="1" height="1" fill="currentColor"/><rect x="5" y="5" width="1" height="1" fill="currentColor"/><rect x="7" y="5" width="1" height="1" fill="currentColor"/>')}
function enterPhoto(){$('#sheet').classList.remove('open');$('#handle').setAttribute('aria-expanded','false');document.body.classList.add('photo');toast('Photo mode: tap anywhere to bring the controls back')}
export function exitPhoto(){document.body.classList.remove('photo')}
let snapBlob=null;
const jumpIdx={};
export function syncJump(){const gb=document.querySelector('#jump button[data-r="granary"]');if(gb&&sim.col)gb.textContent=sim.col.species==='leafcutter'?'Garden':'Granary';$('#jump').hidden=!(page.view==='U'&&$('#stats').hidden&&$('#insp').hidden);$('#hudIcons').hidden=!$('#stats').hidden}
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
speedBtns.forEach(b=>b.addEventListener('click',()=>setSpeed(+b.dataset.v)));
hudBtns.forEach(b=>b.addEventListener('click',()=>{setSpeed(+b.dataset.v);closeBar()}));
speedBtn.addEventListener('click',()=>{speedBar.hidden=!speedBar.hidden;speedBtn.setAttribute('aria-expanded',String(!speedBar.hidden))});
$('#pause').addEventListener('click',()=>{page.paused=!page.paused;syncSpeed()});
$('#flip').addEventListener('click',()=>{const to=page.view==='S'?'U':'S';page.flip={from:page.view,to,t0:performance.now()};page.view=to;$('#flipTo').textContent=to==='S'?'Underground':'Surface';syncDock();updateFit();AudioManager.play('flip');buzz(10);syncJump()});
$('#fitBtn').addEventListener('click',()=>{resetCam(page.view);updateFit()});
$('#statsBtn').addEventListener('click',e=>{const p=$('#stats');p.hidden=!p.hidden;e.currentTarget.setAttribute('aria-expanded',String(!p.hidden));if(!p.hidden)stats(fps);syncJump()});
$('#copyStats').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(statsText);toast('Telemetry copied')}catch(e){const r=document.createRange();r.selectNodeContents($('#statsBody'));const s=getSelection();s.removeAllRanges();s.addRange(r);toast('Text selected: copy it from the menu')}});
$('#muteBtn').addEventListener('click',()=>{setSound(!S.sound);syncMute();toast(S.sound?'Sound on':'Sound muted')});
sndBtn.addEventListener('click',syncMute);
$('#photoBtn').addEventListener('click',enterPhoto);
$('#photoBtn2').addEventListener('click',enterPhoto);
$('#snapBtn').addEventListener('click',()=>{try{const u=cv.toDataURL('image/png');$('#snapImg').src=u;$('#snapDlg').hidden=false;snapBlob=null;cv.toBlob(b=>{snapBlob=b},'image/png')}catch(e){toast('Couldn’t take a snapshot')}});
$('#snapClose').addEventListener('click',()=>{$('#snapDlg').hidden=true});
$('#snapDl').addEventListener('click',()=>{if(!snapBlob){toast('One moment…');return}offerFile(`${((slotMeta[activeSlot]&&slotMeta[activeSlot].name)||'colony').replace(/[^\w\- ]+/g,'').trim()||'colony'}.png`,snapBlob)});
document.querySelectorAll('#jump button').forEach(b=>b.addEventListener('click',()=>{
  const r=b.dataset.r;let list=sim.CH.map((h,i)=>i).filter(i=>sim.CH[i].role===r&&sim.CH[i].cells.length>=4);
  if(r==='nursery')list.sort((p,q)=>(q===sim.col.pref)-(p===sim.col.pref));
  if(!list.length)return;
  jumpIdx[r]=((jumpIdx[r]??-1)+1)%list.length;const h=sim.CH[list[jumpIdx[r]]];
  page.camAnim={px:h.cx+.5,py:h.cy,z:Math.max(cams.U.z,2.4)};toast(h.name);
}));
}
