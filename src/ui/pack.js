/* Asset packs: apply, paste, preview, the Gemini brief. */
import {AudioManager} from '../audio.js';
import {KQ} from '../config.js';
import {paintSurface,paintUnder} from '../render/paint.js';
import {ANT_KEYS,BIOME_TILES,ITEM_KEYS,REQ_KEYS,SpriteManager} from '../render/sprites.js';
import {sim} from '../sim/state.js';
import {$} from './dom.js';
import {toast} from './hud.js';
/* ===================== IndexedDB pack storage (localStorage fallback + migration) ===================== */
const PACK_DB='antsim-pack-db',PACK_STORE='packs',PACK_KEY='active',LS_KEY='antsim-pack';
let packDbP=null;
function openPackDB(){
  if(packDbP)return packDbP;
  if(typeof indexedDB==='undefined')return Promise.reject(new Error('IndexedDB unavailable'));
  packDbP=new Promise((res,rej)=>{
    try{
      const r=indexedDB.open(PACK_DB,1);
      r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains(PACK_STORE))db.createObjectStore(PACK_STORE)};
      r.onsuccess=()=>{const db=r.result;db.onclose=()=>{packDbP=null};res(db)};
      r.onerror=()=>{packDbP=null;rej(r.error)};
      r.onblocked=()=>{packDbP=null;rej(new Error('IndexedDB blocked'))};
    }catch(e){packDbP=null;rej(e)}
  });
  return packDbP;
}
function packTx(mode,fn){
  return openPackDB().then(db=>new Promise((res,rej)=>{
    const tx=db.transaction(PACK_STORE,mode),r=fn(tx.objectStore(PACK_STORE));
    tx.oncomplete=()=>res(r&&r.result);
    tx.onerror=()=>rej(tx.error);
    tx.onabort=()=>rej(tx.error||new Error('IndexedDB aborted'));
  }));
}
function readLsPack(){try{const s=localStorage.getItem(LS_KEY);return s?JSON.parse(s):null}catch(e){return null}}
export async function saveStoredPack(p){
  try{
    await packTx('readwrite',st=>st.put(p,PACK_KEY));
    try{localStorage.removeItem(LS_KEY)}catch(e){}
    return true;
  }catch(_){
    try{localStorage.setItem(LS_KEY,JSON.stringify(p));return true}catch(__){return false}
  }
}
export async function loadStoredPack(){
  try{
    const saved=await packTx('readonly',st=>st.get(PACK_KEY));
    if(saved&&typeof saved==='object')return saved;
    const legacy=readLsPack();
    if(legacy&&typeof legacy==='object'){
      try{await packTx('readwrite',st=>st.put(legacy,PACK_KEY));try{localStorage.removeItem(LS_KEY)}catch(e){}}catch(e){}
      return legacy;
    }
    return null;
  }catch(_){
    const legacy=readLsPack();
    return legacy&&typeof legacy==='object'?legacy:null;
  }
}
export async function clearStoredPack(){
  try{await packTx('readwrite',st=>st.delete(PACK_KEY))}catch(e){}
  try{localStorage.removeItem(LS_KEY)}catch(e){}
}
/* ===================== asset packs ===================== */
const BRIEF=$('#brief').textContent.trim();
let packRaw=null,packErrs=[],packGen=0;
export function applyPack(p){
  const gen=++packGen;
  SpriteManager.reset();
  const errs=[];
  if(!p||typeof p!=='object'||Array.isArray(p))errs.push('The pack is not a JSON object');
  else{
    if(!['antsim-assets/1','antsim-assets/2','antsim-assets/3','antsim-assets/4'].includes(p.format))errs.push('format should be "antsim-assets/3" or "antsim-assets/4" (loaded anyway)');
    errs.push(...SpriteManager.loadPack(p),...AudioManager.loadPack(p.sounds||{}),...AudioManager.loadAmbience(p.ambience));
  }
  if(sim.W){paintSurface();paintUnder()}
  packRaw=p&&typeof p==='object'?p:null;packErrs=errs;updatePackStatus();drawPreview();
  let readyDone=false;
  const onSheetsReady=(e2)=>{
    if(readyDone||gen!==packGen)return;
    readyDone=true;
    if(Array.isArray(e2)&&e2.length){packErrs=[...errs,...e2];showErrs(packErrs)}
    if(sim.W){paintSurface();paintUnder()}
    updatePackStatus();drawPreview();
  };
  if(p&&p.sheets)SpriteManager.onReady=onSheetsReady;
  if(SpriteManager.ready&&typeof SpriteManager.ready.then==='function')SpriteManager.ready.then(()=>onSheetsReady([]),()=>{});
  return errs;
}
function clearPack(){packGen++;if('onReady' in SpriteManager)SpriteManager.onReady=null;SpriteManager.reset();AudioManager.loadPack({});packRaw=null;packErrs=[];if(sim.W){paintSurface();paintUnder()}clearStoredPack();updatePackStatus();drawPreview()}
export function updatePackStatus(){
  const el=$('#packStatus');
  if(!packRaw){el.textContent='Using placeholder blocks and no sounds. Copy the brief, give it to Gemini, then paste its reply here.';return}
  const ns=Object.values(SpriteManager.spr).filter(v=>!v.gen).length,nd=AudioManager.EVENTS.filter(e=>AudioManager.has(e)).length,miss=REQ_KEYS.filter(k=>!SpriteManager.spr[k]);
  const nb=packRaw.biomes&&typeof packRaw.biomes==='object'?Object.keys(packRaw.biomes).filter(b=>BIOME_TILES[b]).length:0;
  el.textContent=`Pack loaded: ${ns} sprites, ${nd} of ${AudioManager.EVENTS.length} sounds${nb?`, ${nb} biome${nb>1?'s':''}`:''}.`+(miss.length?` Still placeholders: ${miss.join(', ')}.`:'')+(packErrs.length?` ${packErrs.length} warning${packErrs.length>1?'s':''}: open Paste asset pack to see them.`:'');
}
function drawKey(c,kk,x,y,s){
  const SM=SpriteManager;
  if(kk==='spider')SM.spider(c,{ang:0,id:0,st:'prowl'},x,y,s);   // v1.3
  else if(kk==='antlion_pit')SM.pit(c,{id:0,fill:0},x,y,s);
  else if(kk==='web')SM.web(c,{id:0,t:99,hp:3},x,y,s);
  else if(/^(leafcutter|fire|honeypot)_(soldier|queen)$/.test(kk)){const o=SM.species,[sp2,ca]=kk.split('_');SM.species=sp2;SM.ant(c,{role:ca==='queen'?'queen':'soldier',caste:ca==='queen'?'queen':'major',age:100,ang:0,carry:0,L:'S',mv:0,id:0},x,y,s);SM.species=o}
  else if(kk==='beetle')SM.beetle(c,{ang:0,id:0},x,y,s);
  else if(kk==='worm')SM.worm(c,{ang:0,id:0},x,y,s);
  else if(kk==='leafcutter_worker'||kk==='fire_worker'||kk==='honeypot_worker'){const o=SM.species;SM.species=kk.split('_')[0];SM.ant(c,{role:'forager',caste:'minor',age:100,ang:0,carry:0,L:'S',mv:0,id:0},x,y,s);SM.species=o}
  else if(kk==='leaf'||kk==='cactus_fruit')SM.food(c,KQ[kk],x,y,s);
  else if(kk==='root')SM.root(c,x,y,s);
  else if(kk==='alate')SM.ant(c,{role:'alate',caste:'alate',age:100,ang:0,carry:0,L:'S',mv:0,id:0},x,y,s);
  else if(kk==='aphid')SM.aphid(c,x,y,s);
  else if(kk==='meat')SM.food(c,3,x,y,s);
  else if(ANT_KEYS.includes(kk)){const o=SM.species;SM.species='harvester';SM.ant(c,{rival:kk.startsWith('rival'),role:kk==='queen'?'queen':kk.endsWith('soldier')?'soldier':'forager',caste:kk==='queen'?'queen':kk.endsWith('soldier')?'major':'minor',age:kk==='callow'?0:100,ang:0,carry:0,L:'S',mv:0,id:0},x,y,s);SM.species=o}
  else if(kk==='seed'||kk==='berry')SM.food(c,kk==='berry'?2:1,x,y,s);
  else if(kk==='egg'||kk==='larva'||kk==='pupa')SM.brood(c,{stage:['egg','larva','pupa'].indexOf(kk)},x,y,s);
  else if(kk==='corpse')SM.corpse(c,x,y,s);
  else if(kk==='rival_entrance')SM.entrance(c,x,y,s,false,true);
  else if(kk.startsWith('entrance'))SM.entrance(c,x,y,s,kk==='entrance_plugged');
  else if(kk==='replete'||kk==='rally_flag'||kk==='sprout'||kk==='firefly')SM.pellet(c,kk,x,y,s,{replete:1.3,rally_flag:1.2,sprout:.7,firefly:.5}[kk]);   // v1.7
  else SM.pellet(c,kk,x,y,s,kk==='fungus'?.6:1);
}
export function drawPreview(){
  const pc=$('#preview'),d=Math.min(3,window.devicePixelRatio||1),Wd=(pc.clientWidth||320)*d,s=Math.round(9*d),pad=6*d;
  const base={queen:5,soldier:3.7,rival_soldier:3.7,worker:3,callow:3,rival_worker:3,entrance:3.2,entrance_plugged:3.2,rival_entrance:3.2,beetle:3.7,alate:4.4,aphid:1.4,meat:1.4,leafcutter_worker:3,fire_worker:3,worm:3,leaf:1.3,fungus_garden:1.4,cactus_fruit:1.4,root:1,spider:4.4,antlion_pit:3,web:3,leafcutter_soldier:3.7,fire_soldier:3.7,leafcutter_queen:5,fire_queen:5,
    honeypot_worker:3,honeypot_soldier:3.7,honeypot_queen:5,replete:3,rally_flag:3,sprout:1.3,firefly:1};
  let x=pad,y=pad,rowH=0;const pos=[];
  for(const kk of [...ANT_KEYS,...ITEM_KEYS]){if(kk==='title_art')continue;   // the title banner is too big for the strip
    const sp=SpriteManager.spr[kk],sz=(sp?Math.max(sp.w,sp.h)/(3*(SpriteManager.res||1)):(base[kk]||1))*s,cw=Math.max(sz,s*1.4)+pad*2;
    if(x+cw>Wd-pad){x=pad;y+=rowH;rowH=0}
    pos.push([kk,x+cw/2,y+sz/2+pad]);x+=cw;rowH=Math.max(rowH,sz+pad*2);
  }
  const half=y+rowH+pad;pc.width=Wd;pc.height=half*2;pc.style.height=(half*2/d)+'px';
  const c=pc.getContext('2d');c.imageSmoothingEnabled=false;
  c.fillStyle='#4f6c31';c.fillRect(0,0,Wd,half);c.fillStyle='#36241a';c.fillRect(0,half,Wd,half);
  for(const off of [0,half])for(const [kk,px,py] of pos)drawKey(c,kk,px,off+py,s);
}
const dlg=$('#packDlg'),txt=$('#packTxt'),errBox=$('#packErr');
function showErrs(e){errBox.textContent=e.length?'Problems found. Copy these back to Gemini:\n• '+e.join('\n• '):'';$('#copyErr').hidden=!e.length}
function openDlg(mode){
  const brief=mode==='brief';
  $('#packTitle').textContent=brief?'Brief for Gemini':'Paste asset pack';
  $('#packHint').textContent=brief?'Select all of this text, copy it, and paste it into Gemini.':'Paste Gemini’s whole reply. The JSON block is picked out of it. The current pack is shown here so you can copy it too.';
  $('#packApply').hidden=brief;txt.readOnly=brief;
  txt.value=brief?BRIEF:(packRaw?JSON.stringify(packRaw,null,1):'');showErrs(brief?[]:packErrs);
  dlg.hidden=false;if(brief){txt.focus();txt.select()}
}
async function copyText(t,ok){try{await navigator.clipboard.writeText(t);toast(ok);return true}catch(e){return false}}
let clearArm=0;
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
$('#copyBrief').addEventListener('click',async()=>{if(!await copyText(BRIEF,'Brief copied. Paste it into Gemini'))openDlg('brief')});
$('#openPack').addEventListener('click',()=>openDlg('paste'));
$('#packCancel').addEventListener('click',()=>{dlg.hidden=true});
$('#copyErr').addEventListener('click',()=>copyText(errBox.textContent,'Problems copied for Gemini'));
$('#packApply').addEventListener('click',()=>{
  /* big packs may arrive as several ```json replies: paste them all together and they are merged
     (palette, sprites, sounds, tiles, biomes and ambience are combined key by key; later parts win) */
  const raw=txt.value,blocks=[...raw.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map(m=>m[1]).filter(s=>s.includes('{'));
  if(!blocks.length){const a=raw.indexOf('{'),b=raw.lastIndexOf('}');if(a<0||b<a){showErrs(['No JSON object found. Paste the whole reply, including the { … } block.']);return}blocks.push(raw.slice(a,b+1))}
  let p={};
  for(let i=0;i<blocks.length;i++){let q;const s=blocks[i],a=s.indexOf('{'),b=s.lastIndexOf('}');
    try{q=JSON.parse(s.slice(a,b+1))}catch(e){showErrs([`Not valid JSON${blocks.length>1?` in part ${i+1}`:''}: `+e.message]);return}
    if(!q||typeof q!=='object'||Array.isArray(q)){showErrs([`Part ${i+1} is not a JSON object`]);return}
    for(const [k,v] of Object.entries(q))p[k]=['palette','sprites','sounds','tiles','biomes','ambience','sheets'].includes(k)&&p[k]&&typeof v==='object'?{...p[k],...v}:v}
  if(blocks.length>1)toast(`Merged ${blocks.length} parts`);
  const e=applyPack(p);showErrs(e);
  saveStoredPack(p).then(ok=>{if(!ok)toast('Applied, but too large to remember after a reload')});
  if(!e.length){dlg.hidden=true;toast('Asset pack applied')}else toast(`Applied with ${e.length} warning${e.length>1?'s':''}`);
});
$('#packReset').addEventListener('click',e=>{const b=e.currentTarget;if(Date.now()<clearArm){clearPack();clearArm=0;b.textContent='Back to placeholders';toast('Placeholders restored')}else{clearArm=Date.now()+3000;b.textContent='Tap again to remove the pack';setTimeout(()=>{if(Date.now()>=clearArm)b.textContent='Back to placeholders'},3100)}});
}
