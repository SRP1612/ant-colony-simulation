/* Fights: engagements between ants, rivals, beetles and spiders, and the neighbour search that finds them. */
import {S} from '../config.js';
import {burstAlarm,scented} from './fields.js';
import {buildGrid,GC,grid} from './grid.js';
import {hooks} from './hooks.js';
import {sim,SPC} from './state.js';
import {clamp,datan2} from '../util/math.js';
import {rnd} from '../util/rng.js';
/* ---- combat ---- */
export function recordFight(x,y){
  for(const f of sim.fights)if(Math.abs(f.x-x)<3&&Math.abs(f.y-y)<3){f.t=sim.simT;return false}
  sim.fights.push({x,y,t:sim.simT});if(sim.fights.length>10)sim.fights.shift();return true;
}
export function fight(a,dt){
  const t=a.target,R=t&&(t.kind==='beetle'||t.kind==='spider')?2.6:1.8;
  if(!t||t.dead||t.L!=='S'||Math.abs(t.x-a.x)>R||Math.abs(t.y-a.y)>R){a.target=null;return false}
  a.ang=datan2(t.y-a.y,t.x-a.x)+(rnd()-.5)*.6;
  t.hp-=dt*(a.caste==='major'?1:.4)*(.8+rnd()*.4)*(a.rival?1:SPC().dmg);
  const i=(a.y|0)*sim.W+(a.x|0);
  scented(i);if(a.rival)sim.rAlarm[i]=Math.min(4,sim.rAlarm[i]+dt*3);else sim.alarm[i]=Math.min(4,sim.alarm[i]+dt*3);
  if(rnd()<dt*2)recordFight(a.x,a.y);
  if(rnd()<dt*4)hooks.audio.play('skirmish',{x:a.x,y:a.y,L:'S'});
  const nx=clamp(a.x+(rnd()-.5)*.08,1,sim.W-1.01),ny=clamp(a.y+(rnd()-.5)*.08,1,sim.H-1.01);
  if(!sim.rock[(ny|0)*sim.W+(nx|0)]){a.x=nx;a.y=ny}
  return true;
}
function engage(x,y){
  const fresh=!x.target&&!y.target;x.target=y;
  if(!y.target){if(!y.rival&&y.caste==='minor'&&y.carry===1&&rnd()<.5)y.panic=2;else y.target=x}
  if(fresh){sim.rival.skirm++;recordFight((x.x+y.x)/2,(x.y+y.y)/2);hooks.audio.play('fightStart',{x:(x.x+y.x)/2,y:(x.y+y.y)/2,L:'S',alt:'alarm',gain:.55})}
}
export function encounters(){
  const ag=S.aggr/100;if((ag<=0||!sim.rivals.length)&&!sim.beetles.length)return;
  buildGrid(sim.tickN*2+1);const g=grid,gw=g.gw,gh=g.gh,head=g.head,next=g.next,it=g.item;
  for(const bt of sim.beetles){
    const bx=(bt.x/GC)|0,by=(bt.y/GC)|0;
    for(let yy=by-1;yy<=by+1;yy++)for(let xx=bx-1;xx<=bx+1;xx++){
      if(xx<0||yy<0||xx>=gw||yy>=gh)continue;
      for(let s=head[yy*gw+xx];s>=0;s=next[s]){const a=it[s];if(a.role==='alate')continue;
        if(a.target||Math.abs(a.x-bt.x)>2||Math.abs(a.y-bt.y)>2)continue;
        if(a.caste==='major'||(a.carry!==1&&rnd()<.03)){a.target=bt;if(!bt.engaged){bt.engaged=true;sim.col.beetleEnc++;hooks.audio.play('beetle',{x:bt.x,y:bt.y,L:'S'})}recordFight(bt.x,bt.y)}
        else if(rnd()<.06){a.panic=1.2;burstAlarm(bt.x,bt.y,2,1);recordFight(bt.x,bt.y)}   // a lone worker can't take it on: raise the alarm (recruits soldiers) and back off
      }
    }
  }
  if(ag<=0)return;
  for(const r of sim.rivals){
    const bx=(r.x/GC)|0,by=(r.y/GC)|0;
    for(let yy=by-1;yy<=by+1;yy++)for(let xx=bx-1;xx<=bx+1;xx++){
      if(xx<0||yy<0||xx>=gw||yy>=gh)continue;
      for(let s=head[yy*gw+xx];s>=0;s=next[s]){const a=it[s];if(a.role==='alate')continue;
        if(Math.abs(a.x-r.x)>1.3||Math.abs(a.y-r.y)>1.3)continue;
        if(!r.target&&rnd()<ag*(r.caste==='major'?.12:.05)*(r.raid?3:1))engage(r,a);   // per check (15/s), so contact has to last a moment
        if(a.caste==='major'&&!a.target&&(r.target||r.raid||a.raid||ag>.5||Math.hypot(r.x-sim.ex,r.y-sim.ey)<12*sim.SC))engage(a,r);
      }
    }
  }
}
