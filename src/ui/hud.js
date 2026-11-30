/* HUD: toasts, haptics, speed, the view flip, mute, photo mode, snapshot, chamber jump.
   v1.7: the split view switch, the world link in Stats, and the Postcard snapshot (both views on one framed card). */
import {AudioManager} from '../audio.js';
import {S,saveS,YEAR} from '../config.js';
import {fps} from '../main.js';
import {cams,resetCam,size,updateFit} from '../render/camera.js';
import * as camMod from '../render/camera.js';
import {render} from '../render/render.js';
import {summary} from '../bridge.js';
import {GOALS,goalsDone} from '../sim/goals.js';
import {BIO,sim,SPC} from '../sim/state.js';
import {$,cv} from './dom.js';
import {inspFollow,setFollow} from './inspector.js';
import {currentWorld,shareLink,worldUrl} from './share.js';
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
let snapBlob=null,snapKind='view';
/* ---- v1.7 split view: the surface above, the underground below; touching a half makes it the active view (tools.js) ---- */
export function syncSplit(){const on=!!page.split,b=$('#splitBtn');b.textContent=on?'Split view on':'Split view off';b.setAttribute('aria-pressed',String(on));$('#splitHud').setAttribute('aria-pressed',String(on))}
export function toggleSplit(){
  page.split=!page.split;page.flip=null;page.camAnim=null;
  size();updateFit();syncDock();syncJump();syncSplit();
  toast(page.split?'Split view: Surface above, Underground below':'Single view');AudioManager.play('flip');buzz(10);
}
/* ---- snapshots: the canvas as it is, or the Postcard ---- */
function showSnap(c,kind){
  snapKind=kind;$('#snapCur').setAttribute('aria-pressed',String(kind==='view'));$('#snapPost').setAttribute('aria-pressed',String(kind==='postcard'));
  $('#snapImg').src=c.toDataURL('image/png');snapBlob=null;c.toBlob(b=>{snapBlob=b},'image/png');
}
/* one whole view, drawn at fit zoom on the main canvas and copied out (the next frame draws the farm as it was) */
function grabView(v){
  const was={view:page.view,split:page.split,flip:page.flip,anim:page.camAnim},cam={...cams[v]};
  try{
    page.view=v;page.split=false;page.flip=null;page.camAnim=null;resetCam(v);
    render(performance.now());camMod.setCam(v);
    const k=camMod.k,x0=Math.max(0,camMod.ox),y0=Math.max(0,camMod.oy),w=Math.round(Math.min(cv.width,camMod.ox+sim.W*k)-x0),h=Math.round(Math.min(cv.height,camMod.oy+sim.H*k)-y0);
    const c=document.createElement('canvas');c.width=Math.max(1,w);c.height=Math.max(1,h);c.getContext('2d').drawImage(cv,x0,y0,c.width,c.height,0,0,c.width,c.height);
    return c;
  }finally{Object.assign(cams[v],cam);page.view=was.view;page.split=was.split;page.flip=was.flip;page.camAnim=was.anim}
}
const colonyName=()=>(activeSlot&&slotMeta[activeSlot]&&slotMeta[activeSlot].name)||'Unsaved colony';
/* the Postcard: a walnut-framed card with the surface on top, the cross-section below and a footer naming the colony */
export async function makePostcard(){
  const fol=inspFollow;setFollow(false);
  let a,b;try{a=grabView('S');b=grabView('U')}finally{setFollow(fol)}
  try{await Promise.race([document.fonts.load('700 30px "Pixelify Sans"'),new Promise(r=>setTimeout(r,800))])}catch(e){}
  const W0=Math.max(a.width,b.width),sa=W0/a.width,sb=W0/b.width,ha=Math.round(a.height*sa),hb=Math.round(b.height*sb);
  const u=Math.max(1,W0/390),pad=Math.round(18*u),gap=Math.round(10*u),foot=Math.round(86*u),bd=Math.round(4*u);
  const W=W0+pad*2,H=pad+ha+gap+hb+gap+foot+pad;
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  /* walnut: a warm gradient with a little grain, a dark rim and a fine gold line inside it */
  const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#3d2a1c');gr.addColorStop(.5,'#2e1f14');gr.addColorStop(1,'#24170e');g.fillStyle=gr;g.fillRect(0,0,W,H);
  g.globalAlpha=.07;for(let i=0,y=0;y<H;i++){const t=(Math.sin(i*12.9898)*43758.5453)%1,hh=Math.max(1,Math.round((1+Math.abs(t)*3)*u));g.fillStyle=i%2?'#f4e9d8':'#000';g.fillRect(0,y,W,hh);y+=hh+Math.round((2+Math.abs(t)*7)*u)}g.globalAlpha=1;
  g.lineWidth=bd*1.5;g.strokeStyle='#5b4230';g.strokeRect(bd*.75,bd*.75,W-bd*1.5,H-bd*1.5);
  g.lineWidth=Math.max(1,u);g.strokeStyle='rgba(241,199,91,.4)';g.strokeRect(bd*2.5,bd*2.5,W-bd*5,H-bd*5);
  const pane=(img,y,h,label)=>{
    g.fillStyle='#160e09';g.fillRect(pad-bd,y-bd,W0+bd*2,h+bd*2);
    g.imageSmoothingEnabled=false;g.drawImage(img,pad,y,W0,h);
    g.font=`700 ${Math.round(13*u)}px "Pixelify Sans",system-ui,sans-serif`;const tw=g.measureText(label).width+12*u,th=20*u;
    g.fillStyle='rgba(27,18,12,.82)';g.fillRect(pad+6*u,y+6*u,tw,th);g.fillStyle='#f1c75b';g.textBaseline='middle';g.fillText(label,pad+12*u,y+6*u+th/2);
  };
  pane(a,pad,ha,'Surface');pane(b,pad+ha+gap,hb,'Underground');
  /* the footer strip */
  const fy=pad+ha+gap+hb+gap,sm=summary()||{},pop=sm.n??sim.ants.length,yr=Math.floor((sim.col.yearT||0)/YEAR)+1;
  g.fillStyle='rgba(20,12,8,.6)';g.fillRect(pad-bd,fy,W0+bd*2,foot);g.fillStyle='#f1c75b';g.fillRect(pad-bd,fy,W0+bd*2,Math.max(1,Math.round(2*u)));
  g.textBaseline='alphabetic';g.textAlign='left';
  g.fillStyle='#f1c75b';g.font=`700 ${Math.round(24*u)}px "Pixelify Sans",system-ui,sans-serif`;g.fillText(colonyName()+(sim.col.sandbox?' (Sandbox)':''),pad+8*u,fy+30*u,W0-16*u);
  g.fillStyle='#f4e9d8';g.font=`500 ${Math.round(14*u)}px "Pixelify Sans",system-ui,sans-serif`;
  g.fillText(`${SPC().short} · ${BIO().short} · Year ${yr} · ${sim.col.season} · ${pop} ants · Goals ${goalsDone()}/${GOALS.length}`,pad+8*u,fy+54*u,W0-16*u);
  g.fillStyle='#cdb595';g.font=`400 ${Math.round(12*u)}px system-ui,sans-serif`;g.fillText(`Seed: ${sim.col.seed}`,pad+8*u,fy+75*u);
  g.textAlign='right';g.fillText('Ant Colony Simulation',pad+W0-8*u,fy+75*u);
  return c;
}

async function snapPostcard(){try{showSnap(await makePostcard(),'postcard')}catch(e){console.warn(e);toast('Couldn’t make the postcard')}}
const jumpIdx={};
export function syncJump(){const gb=document.querySelector('#jump button[data-r="granary"]');if(gb&&sim.col)gb.textContent=sim.col.species==='leafcutter'?'Garden':'Granary';$('#jump').hidden=!(page.view==='U'&&$('#stats').hidden&&$('#insp').hidden);$('#hudIcons').hidden=!$('#stats').hidden}
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
speedBtns.forEach(b=>b.addEventListener('click',()=>setSpeed(+b.dataset.v)));
hudBtns.forEach(b=>b.addEventListener('click',()=>{setSpeed(+b.dataset.v);closeBar()}));
speedBtn.addEventListener('click',()=>{speedBar.hidden=!speedBar.hidden;speedBtn.setAttribute('aria-expanded',String(!speedBar.hidden))});
$('#pause').addEventListener('click',()=>{page.paused=!page.paused;syncSpeed()});
$('#flip').addEventListener('click',()=>{const to=page.view==='S'?'U':'S';page.flip=page.split?null:{from:page.view,to,t0:performance.now()};page.view=to;/* split view: the other half becomes active, no card flip */$('#flipTo').textContent=to==='S'?'Underground':'Surface';syncDock();updateFit();AudioManager.play('flip');buzz(10);syncJump()});
$('#fitBtn').addEventListener('click',()=>{resetCam(page.view);updateFit()});
$('#statsBtn').addEventListener('click',e=>{const p=$('#stats');p.hidden=!p.hidden;e.currentTarget.setAttribute('aria-expanded',String(!p.hidden));if(!p.hidden)stats(fps);syncJump()});
$('#shareWorld').addEventListener('click',()=>shareLink(worldUrl(currentWorld())));   // v1.7
$('#splitBtn').addEventListener('click',toggleSplit);$('#splitHud').addEventListener('click',toggleSplit);syncSplit();
$('#copyStats').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(statsText);toast('Telemetry copied')}catch(e){const r=document.createRange();r.selectNodeContents($('#statsBody'));const s=getSelection();s.removeAllRanges();s.addRange(r);toast('Text selected: copy it from the menu')}});
$('#muteBtn').addEventListener('click',()=>{setSound(!S.sound);syncMute();toast(S.sound?'Sound on':'Sound muted')});
sndBtn.addEventListener('click',syncMute);
$('#photoBtn2').addEventListener('click',enterPhoto);
$('#snapBtn').addEventListener('click',()=>{try{showSnap(cv,'view');$('#snapDlg').hidden=false}catch(e){toast('Couldn’t take a snapshot')}});
$('#snapCur').addEventListener('click',()=>{try{showSnap(cv,'view')}catch(e){toast('Couldn’t take a snapshot')}});
$('#snapPost').addEventListener('click',snapPostcard);
$('#snapClose').addEventListener('click',()=>{$('#snapDlg').hidden=true});
$('#snapDl').addEventListener('click',()=>{if(!snapBlob){toast('One moment…');return}offerFile(`${((slotMeta[activeSlot]&&slotMeta[activeSlot].name)||'colony').replace(/[^\w\- ]+/g,'').trim()||'colony'}${snapKind==='postcard'?'-postcard':''}.png`,snapBlob)});
document.querySelectorAll('#jump button').forEach(b=>b.addEventListener('click',()=>{
  const r=b.dataset.r;let list=sim.CH.map((h,i)=>i).filter(i=>sim.CH[i].role===r&&sim.CH[i].cells.length>=4);
  if(r==='nursery')list.sort((p,q)=>(q===sim.col.pref)-(p===sim.col.pref));
  if(!list.length)return;
  jumpIdx[r]=((jumpIdx[r]??-1)+1)%list.length;const h=sim.CH[list[jumpIdx[r]]];
  page.camAnim={px:h.cx+.5,py:h.cy,z:Math.max(cams.U.z,2.4)};toast(h.name);
}));
}
