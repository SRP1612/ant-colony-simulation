/* Counts the Stats panel and the alerts need, worked out wherever the sim runs (the worker sends them 4 times a
   second), so the page never has to walk thousands of ants itself. */
import {capOf,midCap} from './fields.js';
import {sim} from './state.js';
export function summary(){
  const role={queen:0,nurse:0,excavator:0,forager:0,scout:0,soldier:0,alate:0};let surf=0,hungry=0;
  for(const a of sim.ants){role[a.role]=(role[a.role]||0)+1;if(a.L==='S')surf++;if(a.role!=='queen'&&a.role!=='alate'&&a.energy<.2)hungry++}
  const brood=[0,0,0];let eggs=false;for(const b of sim.brood){brood[b.stage]++;if(b.stage===0)eggs=true}
  const ch={granary:0,nursery:0,midden:0,spare:0};let big=0,crack=0,crackName='';
  for(const h of sim.CH){if(h.cells.length&&ch[h.role]!==undefined)ch[h.role]++;if(h.cells.length>=4)big++;if(h.stress>.3){crack++;if(!crackName)crackName=h.name||'a chamber'}}
  let honey=0;for(const u of sim.uFood)if(u.k==='honeydew')honey++;
  let repleteFood=0;const reps=sim.repletes||[];for(const r of reps)repleteFood+=r.amt;   // v1.7
  return{n:sim.ants.length,role,surf,hungry,brood,eggs,ch,big,crack,crackName,honey,
    capG:capOf('granary')*5,capM:midCap(),rubble:sim.digPlan.some(p=>p.rubble),digging:sim.digT>=0,
    corpses:sim.corpses.length,worms:sim.worms.length,wormIn:sim.worms.some(w=>w.exposed),rivals:sim.rivals.length,
    aphids:sim.aphids.length,pastures:sim.pastures.length,beetles:sim.beetles.length,spiders:sim.spiders.length,webs:sim.webs.length,pits:sim.pits.length,
    wEnt:sim.water?sim.water[sim.entI]:0,
    repletes:reps.length,repleteFood,sprouts:(sim.sprouts||[]).length,sandbox:!!(sim.col&&sim.col.sandbox),beacon:sim.beacon?sim.beacon.kind:null};
}
