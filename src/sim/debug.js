/* Test and benchmark helper: founds a seeded colony on a given map and tops it up to n ants by copying the existing role
   mix (about half the new foragers and scouts start on the surface), with a minute of settling in between. Used by
   window.antsim.grow and tools/test/perf_scale.js, in either mode. */
import {S} from '../config.js';
import {mkAnt} from './ants.js';
import {init,tick} from './colony.js';
import {sim} from './state.js';
import {pickCell} from '../world/terrain.js';
import {DT} from '../util/math.js';
export function growColony(o){
  Object.assign(S,{map:o.map||S.map,foodRate:60,predators:true,season:'auto'});
  init('balanced',{seed:o.seed,species:o.species,biome:o.biome});
  const n=o.n|0,top=()=>{const pool=sim.ants.filter(a=>a.role!=='queen'&&a.role!=='alate');let k=0;
    while(sim.ants.length<n){const p=pool[k++%pool.length],ci=pickCell(1+(k%(sim.CH.length-1)));
      const a=mkAnt(p.role,p.caste,ci%sim.W,(ci/sim.W)|0,Math.random()*200);a.energy=1;a.life=1e6;
      if((a.role==='forager'||a.role==='scout')&&Math.random()<.5){a.L='S';a.x=sim.ex+.5+(Math.random()-.5);a.y=sim.ey+.5+(Math.random()-.5);a.ang=Math.random()*6.283;a.hs=1;a.fs=0;a.timer=0;a.st='out';a.dumpR=2.5+Math.random()*4}}};
  for(let i=0;i<300;i++)tick(DT);top();
  for(let i=0;i<900;i++){tick(DT);if(i%150===0){top();sim.col.food=Math.max(sim.col.food,400)}}top();
  return{W:sim.W,H:sim.H,ants:sim.ants.length,surface:sim.ants.filter(a=>a.L==='S').length};
}
