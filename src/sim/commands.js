/* Everything the page does to the colony, as named commands: the tools, the Rainburst, settings, new colony and load,
   and the test hooks. The page calls them through src/bridge.js, which runs them right here when the sim is on the page,
   or posts {t:'cmd',name,args} to the worker, which runs the same function there. Nothing here touches the page: sounds,
   toasts and buzzes go out through hooks, like everything else the sim says. */
import {S} from '../config.js';
import {init} from './colony.js';
import {blockCell,bypass,collapse,handCarve,stability} from './dig.js';
import {burstAlarm} from './fields.js';
import {checkGoals} from './goals.js';
import {hooks} from './hooks.js';
import {fillPitAt,placePit,setPredators,spawnSpider,spinWeb} from './predators.js';
import {launchRaid,refoundRival,rivalDefeated} from './rival.js';
import {restore} from './save.js';
import {logEvent,sim} from './state.js';
import {dcos,dsin,TAU} from '../util/math.js';
import {rnd} from '../util/rng.js';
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
      if(type===2){sim.fAmt[j]=Math.min(14,sim.fAmt[j]+8);sim.fQ[j]=2}else{sim.fAmt[j]=Math.min(8,sim.fAmt[j]+2);if(sim.fQ[j]!==2)sim.fQ[j]=1}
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
  /* ---- test and debug hooks (window.antsim) ---- */
  launchRaid(){return launchRaid()},rivalDefeated(){rivalDefeated()},refoundRival(){refoundRival()},
  collapse(c,bx){collapse(c,bx)},stability(){stability()},bypass(){bypass()},
  blockCell(x,y){blockCell(x,y)},handCarve(x,y,first){handCarve(x,y,first)},
  spawnSpider(x,y){spawnSpider(x,y)},placePit(near){placePit(near)},spinWeb(x,y){spinWeb(x,y)},fillPitAt(x,y){return fillPitAt(x,y)},
  checkGoals(q){checkGoals(q)}
};
