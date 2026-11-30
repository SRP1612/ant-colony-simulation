/* The title screen (v1.6): Continue, New colony (map size and starting conditions), Saved colonies, the booklet.
   It shows at launch over the paused farm. Under automation (navigator.webdriver) it is skipped unless the page is
   opened with ?title=1, so the tests drive the game as before; ?title=0 skips it anywhere.
   v1.7: a shared world link (?seed=…) opens it straight into New colony, filled in; Daily terrarium fills it with
   today's world; a save slot's "New colony" opens the same setup for that slot. */
import {AudioManager} from '../audio.js';
import {BIOMES,MAPS,PRESETS,S,SPECIES,VERSION} from '../config.js';
import {SpriteManager} from '../render/sprites.js';
import {sim} from '../sim/state.js';
import {page} from '../view.js';
import {$,esc} from './dom.js';
import {syncSpeed} from './hud.js';
import {activeSlot,firstRun,foundColony,NAMES,saveSlot,SLOTS,slotMeta} from './slots.js';
import {cleanShareUrl,dailyNote,dailyWorld,readShared,shareLink,worldUrl} from './share.js';

const q=new URLSearchParams(location.search).get('title');
let shared=readShared();   // a shared world link, used once: the first time the title opens
export const titleWanted=q==='1'||(q!=='0'&&(!navigator.webdriver||!!shared));

const T={map:'M',species:'harvester',biome:'forest',preset:'balanced',season:'auto',aggr:30,pred:true,slot:1,fresh:false,share:false};
let wasPaused=false,onClose=null,raf=0;
const scr=$('#titleScr'),mainEl=$('#tsMain'),setupEl=$('#tsSetup');

/* a segmented row of buttons: data-v values; get() is the current value, set(v) changes it */
function seg(id,get,set,after){
  const el=$(id),bs=()=>[...el.querySelectorAll('button')];
  const sync=()=>{for(const b of bs())b.setAttribute('aria-pressed',String(b.dataset.v===String(get())));if(after)after()};
  el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!el.contains(b))return;set(b.dataset.v);sync()});
  return sync;
}
const fill=(id,Tab)=>{$(id).innerHTML=Object.entries(Tab).map(([k,v])=>`<button data-v="${k}">${esc(v.short)}<small>${esc(v.sub)}</small></button>`).join('')};
fill('#tsSpecies',SPECIES);fill('#tsBiome',BIOMES);
$('#tsPreset').innerHTML=Object.entries(PRESETS).map(([k,p])=>`<button data-v="${k}">${esc(p.name.split(' ').pop())}</button>`).join('');
const spDesc=()=>{$('#tsSpDesc').textContent=`${SPECIES[T.species].desc} ${BIOMES[T.biome].desc}`};
const prDesc=()=>{$('#tsPresetDesc').textContent=`${PRESETS[T.preset].name}: ${PRESETS[T.preset].desc}`};
const syncMap=seg('#tsMap',()=>T.map,v=>{T.map=v});
const syncSp=seg('#tsSpecies',()=>T.species,v=>{T.species=v},spDesc);
const syncBi=seg('#tsBiome',()=>T.biome,v=>{T.biome=v},spDesc);
const syncRival=seg('#tsRival',()=>T.aggr,v=>{T.aggr=+v});
const syncPreset=seg('#tsPreset',()=>T.preset,v=>{T.preset=v;T.aggr=PRESETS[v].s.aggr;syncRival()},prDesc);   // a scenario brings its own rival setting
const syncSeason=seg('#tsSeason',()=>T.season,v=>{T.season=v});
const syncPred=seg('#tsPred',()=>T.pred?'1':'0',v=>{T.pred=v==='1'});
const slotNote=()=>{const m=slotMeta[T.slot];$('#tsSlotNote').textContent=T.fresh&&T.slot===activeSlot?'':m?`Replaces ${m.name}.`:''};
const syncSlot=seg('#tsSlot',()=>T.slot,v=>{T.slot=+v},slotNote);

/* the seed box: a number is used as it is; any other text is hashed, so "backyard" is a seed too */
function seedOf(txt){
  const t=String(txt||'').trim();if(!t)return undefined;
  if(/^\d+$/.test(t)&&+t<2**32)return +t;
  let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0;
}
function renderSlotRow(){
  $('#tsSlot').innerHTML=SLOTS.map(k=>{const m=slotMeta[k],fresh=T.fresh&&k===activeSlot;return `<button data-v="${k}">${k}<small>${esc(m&&!fresh?m.name:'empty')}</small></button>`}).join('');
}
/* opens New colony. pre (optional): a world to fill in {seed, species, biome, map, preset, season, aggr, pred, name, note,
   slot}: a shared link, the Daily terrarium, or a save slot's New colony. Without one the seed box starts blank. */
function openSetup(pre){
  pre=pre&&!(pre instanceof Event)?pre:null;
  /* where to save: the slot asked for; on a first run the automatic starter colony; else the first empty slot; else the oldest save */
  const empty=SLOTS.find(k=>!slotMeta[k]);
  T.slot=pre&&SLOTS.includes(pre.slot)?pre.slot:T.fresh&&activeSlot?activeSlot:empty||SLOTS.slice().sort((a,b)=>(slotMeta[a].saved||0)-(slotMeta[b].saved||0))[0];
  const used=new Set(SLOTS.filter(k=>slotMeta[k]&&!(T.fresh&&k===activeSlot)).map(k=>slotMeta[k].name));
  $('#tsName').value=pre&&pre.name||NAMES.find(n=>!used.has(n))||`Colony ${T.slot}`;
  $('#tsSeed').value=pre&&pre.seed!=null?String(pre.seed):'';
  if(pre){
    for(const [k,v] of [['map','map'],['species','species'],['biome','biome'],['season','season']])if(pre[k]!=null)T[v]=pre[k];
    if(PRESETS[pre.preset]){T.preset=pre.preset;T.aggr=PRESETS[pre.preset].s.aggr}
    if(Number.isFinite(pre.aggr))T.aggr=pre.aggr;
    if(typeof pre.pred==='boolean')T.pred=pre.pred;
  }
  T.share=!!(pre&&pre.share);
  $('#tsSetupNote').textContent=pre&&pre.note||'';
  renderSlotRow();
  syncMap();syncSp();syncBi();syncPreset();syncRival();syncSeason();syncPred();syncSlot();
  mainEl.hidden=true;setupEl.hidden=false;scr.classList.add('setup');
  $('#tsSetup .scroll1').scrollTop=0;if(!pre)$('#tsName').focus({preventScroll:true});
}
/* the setup screen's world, as a link (a blank seed box gets a random seed first, so the link is one exact world) */
function setupWorld(){
  const box=$('#tsSeed');if(!box.value.trim())box.value=String((Math.random()*4294967296)>>>0);
  return{seed:box.value.trim(),species:T.species,biome:T.biome,map:T.map,preset:T.preset,season:T.season,aggr:T.aggr,pred:T.pred};
}
/* the Daily terrarium button: today's date (UTC) and what it brings */
function syncDaily(){const w=dailyWorld(),SP=SPECIES[w.species],BI=BIOMES[w.biome];$('#tsDailyMeta').textContent=`${w.label} · ${SP?SP.short:''} · ${BI?BI.short:''} · ${PRESETS[w.preset].name.split(' ').pop()}`}
function openDaily(){const w=dailyWorld();openSetup({...w,note:dailyNote(w)})}
/* a save slot's New colony (the Colonies dialog): the title screen's full setup, saving into that slot */
export function openSetupForSlot(k){
  if(scr.hidden)openTitle();
  openSetup({slot:k,seed:'',species:sim.col?sim.col.species:T.species,biome:sim.col?sim.col.biome:T.biome});
}
function showMain(){
  const m=activeSlot&&slotMeta[activeSlot],cont=$('#tsContinue');
  cont.hidden=!m||T.fresh;
  if(m&&!T.fresh)$('#tsContMeta').textContent=`${m.name} · ${(SPECIES[m.species]||SPECIES.harvester).short} · ${(BIOMES[m.biome]||BIOMES.forest).short} · ${m.pop||0} ants`;
  $('#tsNew').classList.toggle('primary',cont.hidden);
  setupEl.hidden=true;mainEl.hidden=false;scr.classList.remove('setup');
}

/* the art above the title: the pack's title_art sprite (up to 4 frames, 96x48 at res 1) or a placeholder strip of soil and ants */
function drawArt(now){
  raf=scr.hidden?0:requestAnimationFrame(drawArt);
  const cv=$('#tsArt'),c=cv.getContext('2d'),W=cv.width,H=cv.height,sp=SpriteManager.spr&&SpriteManager.spr.title_art;
  c.imageSmoothingEnabled=false;c.clearRect(0,0,W,H);
  if(sp&&sp.frames&&sp.frames.length){const f=sp.frames[Math.floor(now/500)%sp.frames.length];c.drawImage(f,0,0,W,H);return}
  c.fillStyle='#6f9a3a';c.fillRect(0,H*.38,W,4);c.fillStyle='#5b3c24';c.fillRect(0,H*.38+4,W,H);
  c.fillStyle='#2a1a10';c.fillRect(W*.48,H*.38,8,H*.4);c.fillRect(W*.2,H*.72,W*.6,8);
  for(let i=0;i<4;i++){const x=((now/40+i*W/4)%(W+20))-10,y=H*.72+4;
    if(!SpriteManager.draw(c,SpriteManager.wk,x,y,1,1,(now/120|0)+i,2))c.fillRect(x-3,y-2,6,4)}
}

export function openTitle(cb){
  onClose=cb||null;T.fresh=!!firstRun;
  wasPaused=page.paused;page.paused=true;syncSpeed();AudioManager.ambHold=true;   // no ambience until the game starts
  $('#tsVer').textContent=`v${VERSION}`;syncDaily();
  showMain();scr.hidden=false;if(!raf)raf=requestAnimationFrame(drawArt);
  if(shared){const w=shared;shared=null;   // a shared world link: straight into New colony, filled in
    openSetup({...w,share:true,note:'Shared world ready — pick a save slot and Found the colony!'})}
}
/* the ambience waits until the farm is actually running: ten drawn frames and the sim's clock moving on twice (the worker
   sends colony state 4 times a second), or paused; so a new colony's world generation and first paint pass in silence.
   A dialog left open over the farm (Saved colonies from the title) starts the wait again; reopening the title keeps it held;
   10 s after the last dialog closes is the backstop */
function releaseAmb(){
  let f=0,moved=0,yt=null,t0=performance.now();
  const step=()=>{if(!scr.hidden)return;
    if(document.querySelector('.dlg:not([hidden])')){f=moved=0;t0=performance.now();requestAnimationFrame(step);return}
    const c=sim.col,y=c&&c.yearT;if(c){f++;if(yt!=null&&y!==yt)moved++;yt=y}
    if((f>=10&&(moved>=2||page.paused))||performance.now()-t0>10000){AudioManager.ambHold=false;return}
    requestAnimationFrame(step)};
  requestAnimationFrame(step);
}
function closeTitle(){scr.hidden=true;releaseAmb();page.paused=wasPaused;syncSpeed();const f=onClose;onClose=null;if(f)f()}

export function setup(){
  $('#tsContinue').addEventListener('click',closeTitle);
  $('#toTitle').addEventListener('click',async()=>{if(activeSlot)await saveSlot(activeSlot,true);openTitle()});
  $('#tsNew').addEventListener('click',()=>openSetup());
  $('#tsDaily').addEventListener('click',openDaily);
  $('#tsShare').addEventListener('click',()=>{const w=setupWorld();shareLink(worldUrl(w),`An ant colony world to found: ${SPECIES[w.species].name}, ${BIOMES[w.biome].name.toLowerCase()}`)});
  $('#tsBack').addEventListener('click',showMain);
  /* Saved colonies: the title closes once the dialog is up, so the ambience never gets a gap to start in */
  $('#tsSlots').addEventListener('click',async()=>{$('#openSlots').click();const t0=performance.now();
    while($('#slotsDlg').hidden&&performance.now()-t0<3000)await new Promise(r=>requestAnimationFrame(r));
    closeTitle()});
  $('#tsStart').addEventListener('click',async()=>{
    const b=$('#tsStart');if(b.disabled)return;b.disabled=true;
    try{
      await foundColony({slot:T.slot,name:$('#tsName').value,map:T.map,preset:T.preset,species:T.species,biome:T.biome,
        season:T.season,aggr:T.aggr,predators:T.pred,seed:seedOf($('#tsSeed').value)});
      cleanShareUrl();   // the shared world is founded: a reload offers Continue as usual
      T.fresh=false;T.share=false;wasPaused=false;closeTitle();
    }finally{b.disabled=false}
  });
  /* defaults: the settings the player used last */
  if(MAPS[S.map])T.map=S.map;T.pred=S.predators!==false;
}
