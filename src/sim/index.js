/* The simulation with no page: import this in Node (tests) or, next, in a Web Worker. Nothing under sim/, world/,
   util/ or config.js touches document, canvas or AudioContext; the page plugs its side in through hooks.js. */
import {sim} from './state.js';
import {S,MAPS,PRESETS} from '../config.js';
import {init,tick} from './colony.js';
import {snapshot,checkSave,restore} from './save.js';
import {hooks} from './hooks.js';
import {rndState} from '../util/rng.js';
export {sim,S,MAPS,PRESETS,init,tick,snapshot,checkSave,restore,hooks,rndState};
/* the simulation half of window.antsim, with the same names, for headless runs */
export const api={S,MAPS,PRESETS,init,tick,snapshot,restoreForTest:d=>restore(d),
  get state(){const s=sim;return{ants:s.ants,brood:s.brood,col:s.col,CH:s.CH,simT:s.simT,rivals:s.rivals,rival:s.rival,W:s.W,H:s.H,aphids:s.aphids,pastures:s.pastures,beetles:s.beetles,spots:s.spots,hist:s.hist,digPlan:s.digPlan}},
  get headless(){return sim.headless},set headless(v){sim.headless=!!v}};
