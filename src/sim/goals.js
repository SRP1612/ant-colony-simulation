/* Milestones (saved in col.goals). The cards, badge and alerts that show them are the page's side, reached through hooks. */
import {CMI,S,YEAR} from '../config.js';
import {capOf} from './fields.js';
import {hooks} from './hooks.js';
import {logEvent,sim} from './state.js';
/* ===================== v1.3 goals, alerts, coach, tool hint, key stats (feat/goals-alerts) =====================
   Milestones are saved with the colony in col.goals = {done:{id:simT}, m:{winter,storm}} (memory for "survive X" goals).
   Alerts, the coach and the tool hint are UI state only. Both checks run from tick() once per sim second. */
export const GOALS=[
  {id:'forage',title:'Bring home 100 food',hint:'Foragers lay food trails home. Drop seeds near the nest to help them.',test:c=>c.foodIn>=100},
  {id:'chamber',title:'Dig a new chamber',hint:'A crowded nest digs: as the colony grows, excavators carve a new room.',test:()=>sim.CH.some((h,i)=>i>CMI&&!h.pending&&h.cells.length>=4)},
  {id:'honey',title:'Milk the aphids',hint:'Ants stroke aphids in the green pastures for honeydew.',test:c=>c.honey>=10},
  {id:'carve',title:'Carve a tunnel by hand',hint:'Underground, pick Carve and drag through 20 cells of soil.',test:c=>c.handCarved>=20},
  {id:'fossil',title:'Unearth a fossil',hint:'Fossils lie deep in the soil. Excavators dig towards one they glimpse; carve down to help.',test:c=>(c.fossils||0)>=1},
  {id:'granary',title:'Fill the granary',hint:'Store food up to the granary’s limit. A bigger colony digs more granaries.',test:c=>{const cap=capOf('granary')*5;return cap>0&&c.food>=cap*.95}},
  {id:'pop100',title:'Grow to 100 ants',hint:'A stocked granary keeps the queen laying.',test:()=>sim.ants.length>=100},
  {id:'beetle',title:'Swarm a beetle',hint:'Beetles wander in from the edges. Too tough for one ant, but not for a crowd.',test:c=>c.beetles>=1},
  {id:'spider',title:'See off a spider',hint:'Wolf spiders hunt lone foragers at night. Soldiers and crowds can drive one off.',test:c=>c.spiders+c.spidersDriven>=1},
  {id:'storm',title:'Ride out a storm',hint:'In heavy rain workers plug the entrance, or the tunnels flood. Try a Rainburst.',test:(c,m)=>m.storm&&!c.plugged&&c.flood===0&&c.rain<.2},
  {id:'winter',title:'Survive the first winter',hint:'Winter has almost no food: fill the granary in autumn.',test:(c,m)=>m.winter&&c.season==='Spring'},
  {id:'flight',title:'First nuptial flight',hint:'A big, well-fed colony raises winged alates in spring and summer; they fly after rain.',test:c=>c.alatesFlown>=1},
  {id:'repel',title:'Survive a rival raid',hint:'Rivals raid at 25%+ aggression. Soldiers meet them at the entrance.',test:()=>sim.rival.raids>=1&&!sim.rival.raidOn},
  {id:'raid',title:'March on the rivals',hint:'With 6+ soldiers and a bigger colony, your ants raid the rival nest.',test:c=>c.raidsOut>=1},
  {id:'pop200',title:'Grow to 200 ants',hint:'Nurseries near 81°F raise brood fastest. Use Warm or Cool on them.',test:()=>sim.ants.length>=200},
  {id:'rival',title:'Defeat the rival colony',hint:'Win skirmishes and raids until their crater collapses.',test:()=>sim.rival.defeats>=1},
  {id:'year3',title:'Reach year III',hint:'Keep the colony going through two full years.',test:c=>c.yearT>=YEAR*2}
];
export function goalsClean(g){
  const o={done:{},m:{}};if(!g||typeof g!=='object')return o;
  /* v1.5 rival-scale: kept in the saved order (the order they were reached), so a loaded colony's state is the same object */
  if(g.done&&typeof g.done==='object')for(const id of Object.keys(g.done)){const t=+g.done[id];if(GOALS.some(x=>x.id===id)&&g.done[id]!=null&&Number.isFinite(t))o.done[id]=t}
  if(g.m&&typeof g.m==='object')for(const k of Object.keys(g.m))if((k==='winter'||k==='storm')&&g.m[k]===true)o.m[k]=true;
  return o;
}
export function goalsState(){if(!sim.col.goals||!sim.col.goals.done||!sim.col.goals.m)sim.col.goals=goalsClean(sim.col.goals);return sim.col.goals}
export const goalsDone=()=>GOALS.filter(x=>goalsState().done[x.id]!=null).length;
export const goalsNext=n=>GOALS.filter(x=>goalsState().done[x.id]==null).slice(0,n);
let glCol=null;
export function goalsTick(dt){
  if((sim.glAcc+=dt)<1)return;sim.glAcc=0;
  try{
    if(glCol!==sim.col){glCol=sim.col;hooks.goalsReset();checkGoals(true);hooks.goalsSync();return}   // new or loaded colony: goals already met are filed quietly
    checkGoals(false);if(!sim.headless)hooks.alerts();
  }catch(e){console.error(e)}
}
export function checkGoals(quiet){
  const g=goalsState(),c=sim.col,m=g.m,hit=[];
  if(c.season==='Winter'&&S.season==='auto')m.winter=true;
  if(c.plugged||c.flood>=4)m.storm=true;
  for(const x of GOALS){if(g.done[x.id]!=null)continue;let ok=false;try{ok=!!x.test(c,m)}catch(e){}if(ok){g.done[x.id]=Math.round(sim.simT);hit.push(x)}}
  if(!hit.length)return;
  hooks.goalsChanged();
  if(quiet){for(const x of hit)logEvent(`Goal reached: ${x.title}`);return}
  for(const x of hit)logEvent(`Goal reached: ${x.title}`);
  hooks.goalReached(hit);
}
