/* v1.7 species signatures and the Keeper's beacon: honeypot repletes (living larders hanging from deep ceilings),
   harvester seeds sprouting in a flooded granary, and the explore marker / rally banner the player plants.
   Everything here draws from rnd() and runs inside tick(), so a seed replays it and a save carries it (save.js). */
import {G} from '../config.js';
import {scented} from './fields.js';
import {hooks} from './hooks.js';
import {logEvent,popB,sim} from './state.js';
import {rnd} from '../util/rng.js';
import {nearAir} from '../world/terrain.js';
/* ===================== honeypot repletes =====================
   sim.repletes: [{kind:'replete', id, x, y, ch, amt, max, L:'U'}]. (x, y) is an open chamber cell whose ceiling cell
   (x, y-1) is solid. While the granary is well stocked (food > 26) young workers swell into new repletes on the ceilings
   of deep granaries, nurseries and the queen's chamber (4 food each, up to 8 held), and top up the ones there (food > 22).
   In a famine (food < 10) they regurgitate it back, a little per second each; an emptied replete climbs down and frees its
   spot. A cave-in that fills a replete's cell bursts it into a puddle of honeydew the workers can carry back. */
export const REPLETE_MAX=8;
const R_ROLES={granary:1,queen:1,nursery:1};
export const repleteCap=()=>Math.round(18*sim.SC*popB());
export function repleteSum(){let s=0;for(const r of sim.repletes)s+=r.amt;return s}
const syncRF=()=>{sim.col.repleteFood=repleteSum()};
const deepCh=ch=>!!R_ROLES[ch.role]&&!ch.pending&&(ch.cy-G)/(sim.H-G)>.28;
function ceilingSpots(){
  const W=sim.W,taken=new Set(),out=[];for(const r of sim.repletes)taken.add(r.y*W+r.x);
  for(let c=0;c<sim.CH.length;c++){const ch=sim.CH[c];if(!deepCh(ch))continue;
    for(const i of ch.cells)if(sim.soil[i]===0&&sim.cham[i]===c&&sim.soil[i-W]>0&&sim.soil[i-W]!==9&&!taken.has(i)&&i!==sim.entI)out.push(i)}
  return out;
}
/* a replete's cell filled in (Block tool, collapse): it bursts, and half its nectar pools as honeydew in the nearest tunnel */
export function burstReplete(k){
  const r=sim.repletes[k],W=sim.W;sim.repletes.splice(k,1);r.dead=true;r.gone='Burst in a cave-in';
  const j=nearAir(r.y*W+r.x);if(j>=0){sim.uFood.push({x:j%W,y:(j/W)|0,k:'honeydew',amt:Math.max(1,Math.round(r.amt/2))});sim.dirty=true}
  sim.col.repletesBurst++;syncRF();hooks.audio.play('replete',{x:r.x+.5,y:r.y+.5,L:'U'});
}
/* blockCell(): drops any replete or sprout in a cell that was just filled */
export function cellFilled(i){
  const W=sim.W,x=i%W,y=(i/W)|0;
  for(let k=sim.repletes.length-1;k>=0;k--)if(sim.repletes[k].x===x&&sim.repletes[k].y===y)burstReplete(k);
  for(let k=sim.sprouts.length-1;k>=0;k--)if(sim.sprouts[k].x===x&&sim.sprouts[k].y===y){sim.sprouts.splice(k,1);sim.dirty=true}
}
/* honeypot workers home with honeydew or cactus fruit: the repletes drink first, the rest goes to the granary */
export function fillRepletes(q){
  for(const r of sim.repletes){if(q<=0)break;if(r.amt<r.max){const g=Math.min(q,r.max-r.amt);r.amt+=g;q-=g}}
  syncRF();return q;
}
export function repleteTick(dt){
  const col=sim.col,R=sim.repletes,W=sim.W;
  if(col.food<10&&R.length){   // famine: the living larders feed the colony
    let given=0;
    for(let k=R.length-1;k>=0;k--){const r=R[k],g=Math.min(r.amt,dt*.6);r.amt-=g;col.food+=g;given+=g;
      if(r.amt<=.05){col.food+=r.amt;r.amt=0;R.splice(k,1);r.dead=true;r.gone='Emptied: climbed down to rejoin the workers';col.repletesSpent++;sim.dirty=true}}
    if(!col.repleteDraw){col.repleteDraw=true;logEvent('Famine: the honeypot repletes are feeding the colony from their stores')}
    if(given>0&&R.length&&rnd()<dt*.4){const r=R[(rnd()*R.length)|0];hooks.audio.play('replete',{x:r.x+.5,y:r.y+.5,L:'U'})}
    syncRF();
  }else if(col.food>22)col.repleteDraw=false;
  if((col.repleteT-=dt)>0)return;
  col.repleteT=2;
  /* housekeeping: a filled cell bursts its replete; one whose ceiling was dug away climbs to the new roof (or bursts) */
  for(let k=R.length-1;k>=0;k--){const r=R[k],i=r.y*W+r.x;
    if(sim.soil[i]!==0){burstReplete(k);continue}
    if(sim.soil[i-W]>0)continue;
    let y=r.y-1;while(y>G+1&&r.y-y<4&&sim.soil[(y-1)*W+r.x]===0)y--;
    const j=y*W+r.x;
    if(sim.soil[j]===0&&sim.soil[j-W]>0&&sim.soil[j-W]!==9&&!R.some(o=>o!==r&&o.x===r.x&&o.y===y)){r.y=y;if(sim.cham[j]>=0)r.ch=sim.cham[j]}else burstReplete(k);
  }
  if(col.species!=='honeypot'||col.season==='Winter'){syncRF();return}
  if(col.food>22)for(const r of R){if(col.food<=22)break;if(r.amt<r.max){const g=Math.min(1,r.max-r.amt);r.amt+=g;col.food-=g}}
  const cap=repleteCap();
  if(col.food>26&&R.length<cap){
    const spots=ceilingSpots();let n=0;
    while(col.food>26&&R.length<cap&&spots.length&&n<3){
      const k=(rnd()*spots.length)|0,i=spots[k];spots[k]=spots[spots.length-1];spots.pop();
      const r={kind:'replete',id:sim.nid++,x:i%W,y:(i/W)|0,ch:sim.cham[i],amt:4,max:REPLETE_MAX,L:'U'};R.push(r);col.food-=4;col.repletesMade++;n++;
      hooks.audio.play('replete',{x:r.x+.5,y:r.y+.5,L:'U'});
      if(col.repletesMade===1){const nm=sim.CH[r.ch]&&sim.CH[r.ch].name||'a deep chamber';logEvent(`The first honeypot replete is swelling with nectar in ${nm}`);hooks.toast(`A honeypot replete is hanging from the ceiling of ${nm}`)}
    }
  }
  syncRF();
}
/* ===================== harvester granary sprouts =====================
   sim.sprouts: [{x, y, ch, t}]. Water standing in a harvester granary (water > 0.35) makes stored seeds sprout: each
   spoils 0.8 food, and at most sproutCap() sprout per flood (col.sproutFlood counts them until the granary dries out).
   Idle workers pull them out to the midden; one left alone rots there (t runs out: +0.5 midden). */
export const sproutCap=()=>Math.round(16*popB());
export function sproutTick(dt){
  const P=sim.sprouts,W=sim.W;
  for(let k=P.length-1;k>=0;k--){const p=P[k];p.t-=dt;
    if(p.t<=0){P.splice(k,1);sim.col.midden+=.5;sim.dirty=true}
    else if(sim.soil[p.y*W+p.x]!==0){P.splice(k,1);sim.dirty=true}}
  if(sim.col.species!=='harvester'||(sim.col.sproutT-=dt)>0)return;
  sim.col.sproutT=1;
  let wet=false;const cap=sproutCap();
  for(let c=0;c<sim.CH.length;c++){const ch=sim.CH[c];if(ch.role!=='granary')continue;
    for(const i of ch.cells){if(!(sim.water[i]>.35))continue;wet=true;
      if(sim.col.food<=4||P.length>=cap||sim.col.sproutFlood>=cap)continue;
      const x=i%W,y=(i/W)|0;if(P.some(p=>p.x===x&&p.y===y)||rnd()>=.12)continue;
      P.push({x,y,ch:c,t:90});sim.col.food=Math.max(0,sim.col.food-.8);sim.col.sproutsMade++;sim.dirty=true;
      hooks.audio.play('sprout',{x:x+.5,y:y+.5,L:'U'});
      if(!sim.col.sproutFlood++){logEvent(`Water seeped into ${ch.name||'the granary'}: stored seeds are sprouting`);hooks.toast('Wet seeds are sprouting in the granary!')}
    }}
  if(!wet)sim.col.sproutFlood=0;
}
/* ===================== the Keeper's beacon =====================
   sim.beacon: null or {kind:'trail'|'rally', x, y, t, maxT}. A trail marker scents the ground so scouts and searching
   foragers head over (ants.js updS); a rally banner draws soldiers to stand and fight there. It fades after maxT s. */
export const BEACON_T=45;
export function beaconTick(dt){
  const b=sim.beacon;if(!b)return;
  b.t-=dt;if(b.t<=0){sim.beacon=null;return}
  if(b.kind==='trail'){const cx=b.x|0,cy=b.y|0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const x=cx+dx,y=cy+dy;if(x<1||y<1||x>=sim.W-1||y>=sim.H-1)continue;const i=y*sim.W+x;if(sim.rock[i])continue;
      scented(i);sim.food[i]=Math.min(6,sim.food[i]+dt*(dx||dy?1.5:3))}}
}
