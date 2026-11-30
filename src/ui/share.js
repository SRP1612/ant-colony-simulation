/* v1.7 shareable worlds: a link that founds the same world (?seed=…&sp=…&bi=…&map=…&pr=…&sn=…&aggr=…&pred=…), and the
   Daily terrarium: one world per UTC day, the same for everyone. The title screen reads a shared link at launch and
   opens New colony filled in with it; the Stats panel and the setup screen make links. */
import {BIOMES,MAPS,PRESETS,S,SPECIES} from '../config.js';
import {sim} from '../sim/state.js';
import {$} from './dom.js';
import {toast} from './hud.js';

const SEASONS=['auto','Spring','Summer','Autumn','Winter'];
const KEYS=['seed','sp','bi','map','pr','sn','aggr','pred'];
const PAGES='https://srp1612.github.io/ant-colony-simulation/';   // file:// (the offline single file) has no address worth sharing
const fnv=t=>{let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};

/* the page's own address without its query or hash */
export function baseUrl(){
  if(!/^https?:$/.test(location.protocol))return PAGES;
  return location.origin+location.pathname;
}
/* a link for a world: p = {seed, species, biome, map, preset, season, aggr, pred} (anything missing is left out) */
export function worldUrl(p){
  const u=new URL(baseUrl()),q=u.searchParams;
  if(p.seed!=null&&String(p.seed).trim())q.set('seed',String(p.seed).trim());
  if(SPECIES[p.species])q.set('sp',p.species);
  if(BIOMES[p.biome])q.set('bi',p.biome);
  if(MAPS[p.map])q.set('map',p.map);
  if(PRESETS[p.preset])q.set('pr',p.preset);
  if(p.season&&p.season!=='auto'&&SEASONS.includes(p.season))q.set('sn',p.season);
  if(Number.isFinite(+p.aggr)&&p.aggr!=='')q.set('aggr',String(Math.round(+p.aggr)));
  if(typeof p.pred==='boolean')q.set('pred',p.pred?'1':'0');
  return u.href;
}
/* the colony being played, as a link */
export const currentWorld=()=>({seed:sim.col.seed,species:sim.col.species,biome:sim.col.biome,map:S.map,preset:sim.col.preset,aggr:S.aggr,pred:S.predators!==false});

/* the shared world this page was opened with, or null: {seed (text), species, biome, map, preset, season, aggr, pred} */
export function readShared(search=location.search){
  const q=new URLSearchParams(search),seed=(q.get('seed')||'').trim().slice(0,20);if(!seed)return null;
  const o={seed};
  const sp=q.get('sp'),bi=q.get('bi'),map=(q.get('map')||'').toUpperCase(),pr=q.get('pr'),sn=q.get('sn'),ag=q.get('aggr'),pd=q.get('pred');
  if(SPECIES[sp])o.species=sp;
  if(BIOMES[bi])o.biome=bi;
  if(MAPS[map])o.map=map;
  if(PRESETS[pr])o.preset=pr;
  {const s=SEASONS.find(x=>x.toLowerCase()===String(sn||'').toLowerCase());if(s)o.season=s}
  if(ag!=null&&/^\d{1,3}$/.test(ag))o.aggr=Math.min(100,+ag);
  if(pd==='0'||pd==='1')o.pred=pd==='1';
  return o;
}
/* drops the share parameters from the address bar (after founding), so a reload offers Continue as usual */
export function cleanShareUrl(){
  try{const u=new URL(location.href);let n=0;for(const k of KEYS)if(u.searchParams.has(k)){u.searchParams.delete(k);n++}
    if(n)history.replaceState(history.state,'',u.pathname+(u.searchParams.toString()?'?'+u.searchParams:'')+u.hash)}catch(e){}
}

/* ---- the Daily terrarium: today's UTC date picks a curated world ---- */
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const utcDay=(d=new Date())=>d.toISOString().slice(0,10);
/* species and biome pairs that make a good day out, with the scenario that suits them */
const DAILY=[
  ['harvester','forest','balanced'],['harvester','desert','drought'],['harvester','jungle','turf'],
  ['leafcutter','jungle','lush'],['leafcutter','forest','balanced'],['leafcutter','jungle','turf'],
  ['fire','desert','turf'],['fire','forest','drought'],['fire','jungle','balanced'],
  ['honeypot','desert','drought'],['honeypot','desert','balanced'],['honeypot','forest','lush']];
export function dailyWorld(day=utcDay()){
  const h=fnv('antsim-daily-'+day),h2=fnv(day+'#map');
  const [species,biome,preset]=DAILY[h%DAILY.length];
  const [,m,d]=day.split('-').map(Number);
  return{day,seed:'daily-'+day,species,biome,preset,map:h2%3===0?'L':'M',season:'auto',aggr:PRESETS[preset].s.aggr,pred:true,
    name:`Daily · ${MON[m-1]} ${d}`,label:`${MON[m-1]} ${d}`};
}
export const dailyNote=w=>`Today's terrarium (${w.day} UTC): ${SPECIES[w.species].name} in the ${BIOMES[w.biome].name.toLowerCase()}, ${PRESETS[w.preset].name}, ${MAPS[w.map].name} map. Everyone gets the same world today: found it and compare colonies!`;

/* shares a link: the phone's share sheet when there is one (it needs the tap that asked for it), else the clipboard,
   else a box to copy it from */
export async function shareLink(url,text){
  const coarse=window.matchMedia&&matchMedia('(pointer:coarse)').matches,ua=navigator.userActivation;
  if(navigator.share&&coarse&&!navigator.webdriver&&(!ua||ua.isActive)){
    try{await navigator.share({title:'Ant Colony Simulation',text:text||'Found this ant colony world with me',url});return 'shared'}
    catch(e){if(e&&e.name==='AbortError')return 'cancelled'}
  }
  try{await navigator.clipboard.writeText(url);toast('World link copied — share it anywhere!');return 'copied'}
  catch(e){
    $('#ioTitle').textContent='Share world link';$('#ioHint').textContent='Copy this link and send it: it opens the game with the same world ready to found.';
    const ta=$('#ioTxt');ta.readOnly=true;ta.value=url;
    $('#ioBtns').innerHTML='<button id="ioDone" class="primary">Done</button>';$('#ioDone').onclick=()=>{$('#ioDlg').hidden=true};
    $('#ioDlg').hidden=false;ta.focus();ta.select();return 'shown';
  }
}
