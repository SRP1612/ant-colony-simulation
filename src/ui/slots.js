/* Save slots (IndexedDB), new colony dialog, export and import, auto-save. */
import {BIOMES,MAPS,PRESETS,S,saveS,SPECIES} from '../config.js';
import {cmd,getSaveRecord,getSnapshot,log as logEvent,restoreSave} from '../bridge.js';
import {packSave,unpackSave} from '../sim/savefile.js';
import {checkSave} from '../sim/save.js';
import {BIO,sim,SPC} from '../sim/state.js';
import {$,esc} from './dom.js';
import {toast} from './hud.js';
import {syncMap,syncPred,syncSeason,syncSliders} from './sheet.js';
import {fmtT} from './stats.js';
/* ===================== persistence: five IndexedDB save slots ===================== */
const IDB={db:null,
  open(){if(this.db)return Promise.resolve(this.db);return new Promise((res,rej)=>{try{const r=indexedDB.open('antsim',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>{this.db=r.result;res(this.db)};r.onerror=()=>rej(r.error)}catch(e){rej(e)}})},
  req(mode,fn){return this.open().then(db=>new Promise((res,rej)=>{const tx=db.transaction('kv',mode),r=fn(tx.objectStore('kv'));tx.oncomplete=()=>res(r&&r.result);tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)}))},
  get(k){return this.req('readonly',st=>st.get(k))},
  put(k,v){return this.req('readwrite',st=>st.put(v,k))},
  del(k){return this.req('readwrite',st=>st.delete(k))}
};
const SLOTS=[1,2,3,4,5];
export const slotMeta={};
export let activeSlot=null;
let saving=false,idbOK=true;
export let firstRun=false;
function metaNow(){return{map:S.map,species:sim.col.species,biome:sim.col.biome,season:sim.col.season,pop:sim.ants.length,food:Math.round(sim.col.food),simT:Math.round(sim.simT),scenario:sim.col.scenario,saved:Date.now()}}
let saveQ=Promise.resolve();
/* saves run one after another; the colony and its card details are captured together, before any waiting, so a new colony founded mid-save can't leak into the old slot's card */
export function saveSlot(k,quiet){if(!k)return Promise.resolve(false);const snap=getSaveRecord(),meta=metaNow();snap.catch(()=>{});   // (the worker takes the snapshot before anything sent after it)
 const p=saveQ.then(()=>doSave(k,quiet,snap,meta));saveQ=p.catch(()=>{});return p}
async function doSave(k,quiet,snap,meta){
  saving=true;
  try{
    await IDB.put('data'+k,await snap);
    slotMeta[k]={...(slotMeta[k]||{name:`Colony ${k}`}),...meta};
    await IDB.put('meta'+k,slotMeta[k]);
    if(!quiet)toast(`Saved ${slotMeta[k].name}`);
    updateSlotUI();return true;
  }catch(e){if(!quiet)toast('Couldn’t save on this device');idbOK=false;return false}
  finally{saving=false}
}
export async function loadSlot(k){
  try{
    const d=await unpackSave(await IDB.get('data'+k));if(!d){toast('That slot is empty');return false}   // v1.4: packed slots, and older plain ones
    restoreSave(d);setActive(k);toast(`Welcome back to ${slotMeta[k]?slotMeta[k].name:'your colony'}`);return true;
  }catch(e){toast('Couldn’t load that colony');console.warn(e);return false}
}
export function setActive(k){activeSlot=k;try{localStorage.setItem('antsim-slot',String(k||''))}catch(e){}updateSlotUI()}
function fmtAgo(ms){const s=(Date.now()-ms)/1000;return s<60?'just now':s<3600?`${Math.round(s/60)} min ago`:s<86400?`${Math.round(s/3600)} h ago`:`${Math.round(s/86400)} d ago`}
const mapShort={S:'Small',M:'Medium',L:'Large',XL:'XL',XXL:'XXL'};
function metaLine(m){return `${(SPECIES[m.species]||SPECIES.harvester).short} · ${(BIOMES[m.biome]||BIOMES.forest).short} · ${mapShort[m.map]||m.map} · ${m.season||'—'} · ${m.pop} ants · food ${m.food} · ${fmtT(m.simT||0)} sim · ${m.scenario||''} · saved ${fmtAgo(m.saved||Date.now())}`}
export function updateSlotUI(){
  const m=activeSlot&&slotMeta[activeSlot];
  $('#slotName').textContent=m?m.name:'Unsaved colony';
  $('#slotMeta').textContent=m?`Slot ${activeSlot} · ${SPC().short} · ${BIO().short} · ${m.scenario||''} · auto-saves`:'Not saved yet: open Colonies to keep it';
  $('#handleTxt').textContent=m?`Controls · ${m.name}`:'Controls & assets';
  if(!$('#slotsDlg').hidden)renderSlots();
}
/* ---- slot cards ---- */
let armed=null;
function arm(btn,key,label){if(armed&&armed.key===key&&Date.now()<armed.t){armed=null;return true}armed={key,t:Date.now()+3000};document.querySelectorAll('.slotBtns .armed').forEach(b=>b.classList.remove('armed'));btn.classList.add('armed');btn.textContent=label;setTimeout(()=>{if(armed&&armed.key===key&&Date.now()>=armed.t)renderSlots()},3100);return false}
function renderSlots(){
  const list=$('#slotList');list.textContent='';
  for(const k of SLOTS){
    const m=slotMeta[k],card=document.createElement('div');card.className='slot'+(k===activeSlot?' active':'');
    const top=document.createElement('div');top.className='slotTop';
    if(m){
      const inp=document.createElement('input');inp.className='txt';inp.maxLength=28;inp.value=m.name;inp.setAttribute('aria-label',`Name of colony in slot ${k}`);
      inp.addEventListener('change',async()=>{m.name=inp.value.trim()||`Colony ${k}`;try{await IDB.put('meta'+k,m)}catch(e){}updateSlotUI()});
      top.append(inp);
      if(k===activeSlot){const b=document.createElement('span');b.className='badge';b.textContent='Playing';top.append(b)}
    }else{const e=document.createElement('span');e.className='slotEmpty';e.textContent=`Slot ${k} · empty`;top.append(e)}
    card.append(top);
    if(m){const ml=document.createElement('div');ml.className='slotMeta';ml.textContent=k===activeSlot?metaLine({...m,...metaNow(),saved:m.saved}):metaLine(m);card.append(ml)}
    const btns=document.createElement('div');btns.className='slotBtns';
    const add=(label,act,cls)=>{const b=document.createElement('button');b.textContent=label;if(cls)b.className=cls;b.addEventListener('click',()=>slotAction(k,act,b));btns.append(b)};
    if(m){
      if(k!==activeSlot)add('Load','load');
      add(k===activeSlot?'Save now':'Save here','save');add('Export','export');add('New colony','new');add('Delete','del','danger');
    }else{add('New colony','new');add('Save current here','save');add('Import','import')}
    card.append(btns);list.append(card);
  }
}
async function slotAction(k,act,btn){
  const occupied=!!slotMeta[k],other=k!==activeSlot;
  if(act==='load'){if(activeSlot)await saveSlot(activeSlot,true);if(await loadSlot(k)){$('#slotsDlg').hidden=true}return}
  if(act==='save'){
    if(occupied&&other&&!arm(btn,'save'+k,'Tap again to overwrite'))return;
    if(!slotMeta[k])slotMeta[k]={name:activeSlot&&slotMeta[activeSlot]?`${slotMeta[activeSlot].name} copy`:`Colony ${k}`};
    if(await saveSlot(k)){setActive(k);renderSlots()}return;
  }
  if(act==='del'){
    if(!arm(btn,'del'+k,'Tap again to delete'))return;
    try{await IDB.del('data'+k);await IDB.del('meta'+k)}catch(e){}
    const nm=slotMeta[k]&&slotMeta[k].name;delete slotMeta[k];if(k===activeSlot)setActive(null);toast(`Deleted ${nm||'colony'}`);renderSlots();return;
  }
  if(act==='new'){if(occupied&&!arm(btn,'new'+k,'Tap again to replace'))return;openNew(k);return}
  if(act==='export'){exportSlot(k);return}
  if(act==='import'){openImport(k);return}
}
/* ---- new colony: name + map + scenario ---- */
let newSlot=1,newMap='S',newPreset='balanced',newSpecies='harvester',newBiome='forest';
const newMapBtns=[...document.querySelectorAll('#newMap button')];
$('#newPresets').innerHTML=Object.entries(PRESETS).map(([key,p])=>`<button data-k="${key}">${esc(p.name)}<small>${esc(p.desc)}</small></button>`).join('');
const presetBtns=[...document.querySelectorAll('#newPresets button')];
const segFill=(id,T,get,set)=>{const el=$(id);el.innerHTML=Object.entries(T).map(([key,v])=>`<button data-v="${key}">${esc(v.short)}<small>${esc(v.sub)}</small></button>`).join('');
  const bs=[...el.querySelectorAll('button')];bs.forEach(b=>b.addEventListener('click',()=>{set(b.dataset.v);sync()}));
  const sync=()=>{bs.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.v===get())));$('#newSpDesc').textContent=`${SPECIES[newSpecies].desc} ${BIOMES[newBiome].desc}`};return sync};
const syncNewSp=segFill('#newSpecies',SPECIES,()=>newSpecies,v=>{newSpecies=v}),syncNewBi=segFill('#newBiome',BIOMES,()=>newBiome,v=>{newBiome=v});
const NAMES=['Oak Hollow','Mossbank','Fern Gully','Pebble Reach','Rootstead','Clover Mound','Bramble Deep','Acorn Rise'];
function openNew(k){
  newSlot=k;newMap=S.map;newPreset='balanced';newSpecies=sim.col.species;newBiome=sim.col.biome;syncNewSp();syncNewBi();
  newMapBtns.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.v===newMap)));presetBtns.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.k===newPreset)));
  const used=new Set(Object.values(slotMeta).map(m=>m.name));$('#newName').value=NAMES.find(n=>!used.has(n))||`Colony ${k}`;
  $('#newTitle').textContent=`New colony in slot ${k}`;$('#newDlg').hidden=false;
}
/* founds a colony and saves it in a slot (the New colony dialog and the title screen). o: {slot,name,map,preset,species,biome}
   and, from the title screen, optional starting conditions: season ('Spring'..'Winter' starts there; seasons still turn),
   aggr (rival aggression %), predators (bool), seed (uint32: the same seed and settings give the same world) */
const START={Spring:.02,Summer:.27,Autumn:.52,Winter:.77};
export async function foundColony(o){
  const k=o.slot;if(activeSlot&&activeSlot!==k)await saveSlot(activeSlot,true);
  const pk=PRESETS[o.preset]?o.preset:'balanced',P=PRESETS[pk];
  Object.assign(S,P.s,{map:MAPS[o.map]?o.map:S.map});
  if(Number.isFinite(o.aggr))S.aggr=o.aggr;
  if(typeof o.predators==='boolean')S.predators=o.predators;
  saveS();
  const io={species:o.species,biome:o.biome};
  if(START[o.season]!=null)io.start=START[o.season];
  if(Number.isFinite(o.seed))io.seed=o.seed>>>0;
  cmd('init',pk,io);syncSliders();syncMap();syncSeason();syncPred();
  const name=String(o.name||'').trim()||`Colony ${k}`;
  logEvent(`${name} founded: ${SPECIES[o.species]?SPECIES[o.species].name:''}, ${BIOMES[o.biome]?BIOMES[o.biome].name:''}, ${P.name}, ${MAPS[S.map].name} map`);
  slotMeta[k]={name};await saveSlot(k,true);setActive(k);
  return name;
}
export {SLOTS,NAMES};
/* ---- export / import (.json, gzip-compressed when the browser can) ---- */
const TA={Float32Array,Uint8Array,Int16Array,Int32Array,Uint8ClampedArray};
function b64(u8){let s2='';for(let i=0;i<u8.length;i+=0x8000)s2+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s2)}
function unb64(t){const b=atob(t),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
const encJSON=v=>JSON.stringify(v,(k2,x)=>ArrayBuffer.isView(x)?{__ta:x.constructor.name,b:b64(new Uint8Array(x.buffer,x.byteOffset,x.byteLength))}:x);
const decJSON=t=>JSON.parse(t,(k2,x)=>x&&x.__ta&&TA[x.__ta]?new TA[x.__ta](unb64(x.b).buffer):x);
async function gz(str,dir){const S2=dir?CompressionStream:DecompressionStream;const st=new Blob([str]).stream().pipeThrough(new S2('gzip'));return new Uint8Array(await new Response(st).arrayBuffer())}
export let ioText='';
let ioName='colony';
async function exportSlot(k){
  try{
    const d=k===activeSlot?await getSnapshot():await unpackSave(await IDB.get('data'+k));if(!d){toast('That slot is empty');return}
    const m=k===activeSlot?{...slotMeta[k],...metaNow()}:slotMeta[k],raw=encJSON(d);
    let pkg;if(window.CompressionStream){pkg={format:'antsim-save/1',meta:m,gz:b64(await gz(raw,true))}}else pkg={format:'antsim-save/1',meta:m,data:JSON.parse(raw)};
    ioText=JSON.stringify(pkg);ioName=(m.name||'colony').replace(/[^\w\- ]+/g,'').trim()||'colony';
    $('#ioTitle').textContent=`Export ${m.name}`;
    $('#ioHint').textContent=`${(ioText.length/1024).toFixed(0)} KB backup. Download it as a .json file, or copy it into a note or a message to yourself.`;
    const ta=$('#ioTxt');ta.readOnly=true;ta.value=ioText.length>200000?ioText.slice(0,2000)+'\n…(too long to show; use Copy or Download)':ioText;
    $('#ioBtns').innerHTML='<button id="ioCopy" class="primary">Copy</button><button id="ioDl">Download .json</button><button id="ioDone">Done</button>';
    $('#ioCopy').onclick=async()=>{try{await navigator.clipboard.writeText(ioText);toast('Backup copied')}catch(e){ta.value=ioText;ta.select();toast('Select all and copy it')}};
    $('#ioDl').onclick=()=>offerFile(`${ioName}-antsim.json`,new Blob([ioText],{type:'application/json'}));
    $('#ioDone').onclick=()=>{$('#ioDlg').hidden=true};
    $('#ioDlg').hidden=false;
  }catch(e){toast('Couldn’t export that colony');console.warn(e)}
}
let importSlot=1;
function openImport(k){
  importSlot=k;$('#ioTitle').textContent=`Import into slot ${k}`;$('#ioHint').textContent='Choose a .json backup, or paste the copied text below.';
  const ta=$('#ioTxt');ta.readOnly=false;ta.value='';
  $('#ioBtns').innerHTML='<button id="ioPick">Choose file</button><button id="ioGo" class="primary">Import</button><button id="ioDone">Cancel</button>';
  $('#ioPick').onclick=()=>$('#ioFile').click();
  $('#ioGo').onclick=doImport;$('#ioDone').onclick=()=>{$('#ioDlg').hidden=true};
  $('#ioDlg').hidden=false;
}
async function doImport(){
  try{
    const raw=$('#ioTxt').value.trim(),a=raw.indexOf('{'),b=raw.lastIndexOf('}');if(a<0)throw new Error('no data');
    const pkg=JSON.parse(raw.slice(a,b+1));if(pkg.format!=='antsim-save/1')throw new Error('not an ant colony backup');
    const d=pkg.gz?decJSON(new TextDecoder().decode(await gz(unb64(pkg.gz),false))):decJSON(JSON.stringify(pkg.data));
    if(!d||!d.a||!d.ants)throw new Error('backup is incomplete');checkSave(d);
    await IDB.put('data'+importSlot,await packSave(d));slotMeta[importSlot]={...(pkg.meta||{}),name:(pkg.meta&&pkg.meta.name)||`Colony ${importSlot}`,saved:Date.now()};await IDB.put('meta'+importSlot,slotMeta[importSlot]);
    if(activeSlot)await saveSlot(activeSlot,true);
    await loadSlot(importSlot);$('#ioDlg').hidden=true;$('#slotsDlg').hidden=true;
  }catch(e){toast(`Couldn’t import: ${e.message}`)}
}
/* ---- file saving: the viewer's downloads capability inside claude.ai, a plain link when self-hosted ---- */
let dlNS;
export async function offerFile(filename,data){
  if(dlNS){
    try{await dlNS.save({filename,data});toast('Saved');return true}
    catch(e){const c=e&&e.code;if(c==='declined')return false;if(c==='host_unavailable'){toast('This app can’t save files: open the colony in a browser, or use Copy');return false}if(c==='rate_limited'){toast('One moment, then try again');return false}toast('Saving isn’t available here: use Copy instead');return false}
  }
  if(dlNS===null&&window.self===window.top){try{const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data])),a=document.createElement('a');a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);return true}catch(e){}}
  toast('Saving isn’t available here: use Copy instead');return false;
}
export async function bootSlots(){
  try{
    for(const k of SLOTS){const m=await IDB.get('meta'+k);if(m)slotMeta[k]=m}
    let want=0;try{want=+localStorage.getItem('antsim-slot')||0}catch(e){}
    if(want&&slotMeta[want]&&await loadSlot(want))return;
    const free=SLOTS.find(k=>!slotMeta[k]);
    if(free&&!Object.keys(slotMeta).length){slotMeta[free]={name:'Oak Hollow'};firstRun=true;logEvent('Oak Hollow founded: Balanced Backyard');await saveSlot(free,true);setActive(free)}
    else updateSlotUI();
  }catch(e){idbOK=false;$('#slotMeta').textContent='Saving isn’t available in this browser';console.warn(e)}
}
/* this module's top-level statements, in their original order; main.js runs every setup() in turn */
export function setup(){
$('#openSlots').addEventListener('click',async()=>{if(activeSlot)await saveSlot(activeSlot,true);renderSlots();$('#slotsDlg').hidden=false});
$('#slotsClose').addEventListener('click',()=>{$('#slotsDlg').hidden=true});
newMapBtns.forEach(b=>b.addEventListener('click',()=>{newMap=b.dataset.v;newMapBtns.forEach(x=>x.setAttribute('aria-pressed',String(x===b)))}));
presetBtns.forEach(b=>b.addEventListener('click',()=>{newPreset=b.dataset.k;presetBtns.forEach(x=>x.setAttribute('aria-pressed',String(x===b)))}));
$('#newClose').addEventListener('click',()=>{$('#newDlg').hidden=true});
$('#newStart').addEventListener('click',async()=>{
  const name=await foundColony({slot:newSlot,name:$('#newName').value,map:newMap,preset:newPreset,species:newSpecies,biome:newBiome});
  $('#newDlg').hidden=true;$('#slotsDlg').hidden=true;toast(`${name} founded`);
});
$('#ioFile').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;const t=await f.text();$('#ioTxt').value=t;e.target.value='';doImport()});
(async()=>{try{dlNS=window.claude&&claude.use?await claude.use('downloads'):null}catch(e){dlNS=null}})();
/* ---- auto-save: every 30 s and whenever the app is hidden ---- */
setInterval(()=>{if(activeSlot&&!document.hidden)saveSlot(activeSlot,true)},30000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&activeSlot)saveSlot(activeSlot,true)});
window.addEventListener('pagehide',()=>{if(activeSlot)saveSlot(activeSlot,true)});
}
