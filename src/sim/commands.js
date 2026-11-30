/* Everything the page does to the colony, as named commands: the tools, the Rainburst, settings, new colony and load,
   and the test hooks. The page calls them through src/bridge.js, which runs them right here when the sim is on the page,
   or posts {t:'cmd',name,args} to the worker, which runs the same function there. Nothing here touches the page: sounds,
   toasts and buzzes go out through hooks, like everything else the sim says. */
import {CBS,CGR,S} from '../config.js';
import {mkAnt} from './ants.js';
import {init} from './colony.js';
import {spawnBeetle,spawnPasture,spawnWorm} from './creatures.js';
import {blockCell,bypass,collapse,handCarve,renumberRoles,setRole,stability} from './dig.js';
import {burstAlarm} from './fields.js';
import {checkGoals} from './goals.js';
import {hooks} from './hooks.js';
import {fillPitAt,placePit,setPredators,spawnSpider,spinWeb} from './predators.js';
import {launchRaid,refoundRival,rivalDefeated} from './rival.js';
import {restore} from './save.js';
import {logEvent,sim,SPC} from './state.js';
import {BEACON_T} from './species.js';
import {dcos,dsin,TAU} from '../util/math.js';
import {rnd} from '../util/rng.js';
import {pickCell} from '../world/terrain.js';
const inMap=(x,y)=>x>=1&&y>=1&&x<sim.W-1&&y<sim.H-1;
export const CMD={
  init(preset,o){init(preset,o)},
  restore(d){restore(d)},
  log(m){logEvent(m)},
  /* settings from the page (sliders, season, predators, speed, map): the sim reads S live */
  settings(s){const pred=S.predators;Object.assign(S,s);if(s.predators!==undefined&&!!s.predators!==!!pred)setPredators(!!S.predators)},
  setPredators(on){S.predators=!!on;setPredators(!!on)},
  /* ---- tools (x, y in cells) ---- */
  nudge(view,x,y){
    if(view==='S'){burstAlarm(x,y,3,3);for(const r of sim.rivals)if(Math.hypot(r.x-x,r.y-y)<6)r.panic=1.5}
    for(const a of sim.ants){if(a.L!==view||a.role==='queen')continue;if(Math.hypot(a.x-x,a.y-y)<6&&a.role!=='soldier')a.panic=1.5}
  },
  carve(x,y,first){if(first)sim.lastCarve=null;handCarve(x|0,y|0,first)},
  blockStart(){sim.col.blocked=new Set()},
  block(x,y){x|=0;y|=0;for(let yy=y-1;yy<=y+1;yy++)for(let xx=x-1;xx<=x+1;xx++)blockCell(xx,yy)},
  blockEnd(){sim.col.checkBypass=true},
  temp(x,y,k,first){const l=sim.spots[sim.spots.length-1];if(first||!l||Math.hypot(l.x-x,l.y-y)>3){sim.spots.push({x,y,k,t:60});if(sim.spots.length>8)sim.spots.shift();sim.dirty=true;return true}return false},
  food(x,y,type){
    if(!inMap(x|0,y|0))return;
    for(let s=0,n=type===2?1:2;s<n;s++){
      const a=rnd()*TAU,d=rnd()*1.4,xx=Math.round(x-.5+dcos(a)*d),yy=Math.round(y-.5+dsin(a)*d);
      if(!inMap(xx,yy))continue;const j=yy*sim.W+xx;if(sim.rock[j]||Math.hypot(xx-sim.ex,yy-sim.ey)<2)continue;
      if(type===4){if(sim.fQ[j]!==4||!(sim.fAmt[j]>0))sim.col.leafCells++;sim.fQ[j]=4;sim.fAmt[j]=Math.min(8,sim.fAmt[j]+3)}   // v1.7: fresh leaf fragments (the leafcutters' food tool)
      else if(type===2){if(sim.fQ[j]===4&&sim.fAmt[j]>0)sim.col.leafCells--;sim.fAmt[j]=Math.min(14,sim.fAmt[j]+8);sim.fQ[j]=2}
      else{if(sim.fQ[j]===4&&sim.fAmt[j]>0)sim.col.leafCells--;sim.fAmt[j]=Math.min(8,sim.fAmt[j]+2);if(sim.fQ[j]!==2)sim.fQ[j]=1}
    }
  },
  rock(x,y,erase){
    const cx=x|0,cy=y|0;if(!inMap(cx,cy))return;
    if(!erase&&fillPitAt(x,y))return;   // v1.3: dropping soil on an antlion pit fills it in
    for(let yy=cy-1;yy<=cy+1;yy++)for(let xx=cx-1;xx<=cx+1;xx++){
      if(!inMap(xx,yy))continue;const j=yy*sim.W+xx;
      if(sim.rock[j]===2)continue;   // v1.4: a log or stone's footprint belongs to the prop, not the Rock tool
      if(erase)sim.rock[j]=0;else if(Math.hypot(xx-sim.ex,yy-sim.ey)>3&&Math.hypot(xx-sim.rival.x,yy-sim.rival.y)>3){sim.rock[j]=1;sim.fAmt[j]=0;sim.fQ[j]=0;sim.home[j]=sim.food[j]=sim.alarm[j]=0}
    }
  },
  rain(){
    logEvent('Rainburst');sim.col.burst=20;sim.col.rain=Math.max(sim.col.rain,.6);
    for(let i=0;i<sim.N;i++){sim.home[i]*=.2;sim.food[i]*=.2;sim.rHome[i]*=.2;sim.rFood[i]*=.2}
    let w=0;for(let k=sim.aphids.length-1;k>=0;k--)if(rnd()<.5){sim.aphids[k].dead=true;sim.aphids.splice(k,1);w++}
    hooks.toast(`Rainburst: trails wash out${w?`, ${w} aphids swept away`:''}, entrance at risk of flooding`);
  },
  /* ---- v1.7 Keeper tools ---- */
  /* plant or lift the Keeper's beacon: 'trail' (explore marker: scouts and searching foragers head over) or 'rally'
     (rally banner: soldiers converge and fight there). null, or tapping the same kind again close by, lifts it */
  beacon(kind,x,y){
    const b=sim.beacon;
    if(kind!=='trail'&&kind!=='rally'||b&&b.kind===kind&&Number.isFinite(x)&&Math.hypot(b.x-x,b.y-y)<3){
      if(b){sim.beacon=null;hooks.toast(b.kind==='trail'?'Explore marker lifted':'Rally banner lifted')}return null}
    if(!Number.isFinite(x)||!Number.isFinite(y)||!inMap(x|0,y|0))return null;
    sim.beacon={kind,x,y,t:BEACON_T,maxT:BEACON_T};
    hooks.audio.play('beacon');
    hooks.toast(kind==='trail'?'Explore marker placed: scouts are heading over':'Rally banner planted: soldiers are converging');
    logEvent(kind==='trail'?'The Keeper placed an explore marker':'The Keeper planted a rally banner');
    return sim.beacon;
  },
  /* a raid on the rival nest, ordered by the Keeper: true if the column marched, else a toast says why not */
  orderRaid(){
    const R=sim.rival,c=sim.col,no=m=>{hooks.toast(m);return false};
    if(R.defeated||R.pop<=0)return no('No rival colony to raid right now');
    if(c.raid)return no('Your raid column is already marching');
    if(c.season==='Winter')return no('Too cold to march in winter');
    if(c.rain>=.45||c.plugged)return no('Wait for the storm to pass before marching');
    let n=0;for(const a of sim.ants)if(a.role==='soldier'&&a.energy>.4&&!a.target)n++;
    if(n<4)return no('Need at least 4 rested soldiers to launch a raid');
    launchRaid();return !!c.raid;
  },
  /* the chamber inspector: give a chamber a new job, or hold its size (no more digging there, no automatic new job) */
  setChamberRole(c,role){
    const ch=sim.CH[c];if(!(c>0)||!ch||ch.pending||!['granary','nursery','midden','spare'].includes(role))return false;
    if(ch.role===role)return false;
    if(ch.role==='granary'||ch.role==='nursery'||ch.role==='midden'){let n=0;for(const h of sim.CH)if(h.role===ch.role&&h.cells.length)n++;
      if(n<=1){hooks.toast(`The colony needs at least one ${ch.role==='granary'&&sim.col.species==='leafcutter'?'fungus garden':ch.role}`);return false}}
    const old=ch.name||'The chamber';setRole(c,role,true);renumberRoles();
    hooks.audio.play('chime');hooks.toast(`${old} is now ${ch.name}`);logEvent(`The Keeper made ${old} into ${ch.name}`);
    return true;
  },
  toggleChamberLock(c){
    const ch=sim.CH[c];if(!(c>0)||!ch)return false;
    ch.locked=!ch.locked;hooks.audio.play('chime');
    hooks.toast(ch.locked?`${ch.name||'Chamber'} locked: the diggers will leave its size alone`:`${ch.name||'Chamber'} unlocked: it can grow again`);
    return ch.locked;
  },
  /* the Sandbox Lab: spawn things on demand. Marks the colony as a sandbox (col.sandbox) */
  sandbox(action,x,y){
    const c=sim.col,has=Number.isFinite(x)&&Number.isFinite(y)&&inMap(x|0,y|0);let ok=true;
    switch(action){
      case 'beetle':if(sim.beetles.length>=4){hooks.toast('Four beetles are wandering already');ok=false;break}
        spawnBeetle(has?x:undefined,has?y:undefined);hooks.toast('A beetle wanders onto the ground');break;
      case 'spider':spawnSpider(has?x:undefined,has?y:undefined);break;
      case 'worm':if(spawnWorm(80))hooks.toast('An earthworm is burrowing through the deep soil');else{hooks.toast('No room for an earthworm in the soil');ok=false}break;
      case 'pasture':if(spawnPasture())hooks.toast('A new aphid pasture has settled in');else{hooks.toast('No room for another aphid pasture');ok=false}break;
      case 'pit':if(placePit(true))hooks.toast('An antlion has dug a pit near the nest');else{hooks.toast('No sandy ground for an antlion pit');ok=false}break;
      case 'meat':{
        let bx=x,by=y;if(!has||y<=2){const a=rnd()*TAU;bx=sim.ex+.5+dcos(a)*5;by=sim.ey+.5+dsin(a)*5}
        for(let s=0;s<9;s++){const a=rnd()*TAU,d=rnd()*2,xx=Math.round(bx-.5+dcos(a)*d),yy=Math.round(by-.5+dsin(a)*d);
          if(!inMap(xx,yy))continue;const j=yy*sim.W+xx;if(sim.rock[j]||Math.hypot(xx-sim.ex,yy-sim.ey)<2)continue;
          if(sim.fQ[j]===4&&sim.fAmt[j]>0)c.leafCells--;sim.fAmt[j]=Math.min(14,sim.fAmt[j]+8);sim.fQ[j]=3}
        hooks.toast('A rich heap of meat lies near the entrance');break;
      }
      case 'workers':{
        const sp=SPC();
        for(let k=0;k<20;k++){const maj=rnd()<sp.sold,j=pickCell(k&1?CBS:CGR);mkAnt(maj?'soldier':'nurse',maj?'major':'minor',j%sim.W,(j/sim.W)|0,0)}
        sim.dirty=true;hooks.toast('20 workers hatched in the nest');break;
      }
      case 'clear_rain':c.shower=null;c.burst=0;c.rain=0;hooks.toast('The clouds part: the rain has stopped');break;
      default:return false;
    }
    c.sandbox=true;if(ok)logEvent(`Sandbox Lab: ${action.replace('_',' ')}`);
    return ok;
  },
  /* ---- test and debug hooks (window.antsim) ---- */
  launchRaid(){return launchRaid()},rivalDefeated(){rivalDefeated()},refoundRival(){refoundRival()},
  collapse(c,bx){collapse(c,bx)},stability(){stability()},bypass(){bypass()},
  blockCell(x,y){blockCell(x,y)},handCarve(x,y,first){handCarve(x,y,first)},
  spawnSpider(x,y){spawnSpider(x,y)},placePit(near){placePit(near)},spinWeb(x,y){spinWeb(x,y)},fillPitAt(x,y){return fillPitAt(x,y)},
  checkGoals(q){checkGoals(q)}
};
