/* The simulation's one home for mutable state: `sim` holds the whole world (grids, ants, colony, rival, creatures).
   Every sim module reads and writes it as sim.X; snapshot()/restore() in save.js turn it into a save and back.
   No page access here or anywhere under sim/ and world/: the sim runs in Node and (next) in a Web Worker. */
import {BIOMES,SPECIES} from '../config.js';
export const sim={
  W:undefined,
  H:undefined,
  N:undefined,
  NB4:undefined,
  ex:undefined,
  ey:undefined,
  entI:undefined,
  SC:1,   // SC = map width relative to Small
  home:undefined,
  food:undefined,
  alarm:undefined,
  rHome:undefined,
  rFood:undefined,
  rAlarm:undefined,
  tmp:undefined,
  rock:undefined,
  fAmt:undefined,
  fQ:undefined,
  mound:undefined,
  soil:undefined,
  cham:undefined,
  water:undefined,
  dprog:undefined,
  tA:undefined,
  tB:undefined,
  tV:undefined,
  uV:undefined,
  origS:undefined,
  traffic:undefined,
  aphidAt:undefined,
  aphids:[],
  pastures:[],
  beetles:[],
  spots:[],
  hist:[],
  events:[],
  evDirty:true,
  roots:undefined,
  worms:[],
  uFood:[],
  CH:undefined,
  brood:undefined,
  corpses:undefined,
  ants:undefined,
  rivals:undefined,
  rival:undefined,
  fights:undefined,
  sdec:undefined,
  fields:undefined,
  digPlan:undefined,
  digT:undefined,
  digCh:undefined,
  dirty:undefined,
  lastBuild:undefined,
  col:undefined,
  simT:undefined,
  nid:undefined,
  allocT:undefined,
  nurseIn:undefined,
  tickN:undefined,
  lastCarve:null,
  /* earthworms tunnel through deep loam; if one breaks into the nest, the workers swarm it */
  
  wormE:null,
  /* ===================== v1.3 content: predators (wolf spider, antlion pits, webs) =====================
     Surface predators that thin out careless foragers: a threat, never a colony-killer. Numbers live in PRED.
     The "Predators" switch in Controls (S.predators) removes them all. Spider: prowls in from the map edges (more at night,
     in jungle and forest; rare in desert; never in winter), stalks a lone forager off the trails, lunges, eats, and may
     leave a web that snags ants for a moment. Soldiers and groups fight it: driven off, or killed for meat.
     Antlion pits sit on sandy ground; an ant that walks in may be caught. Once the colony knows a pit it skirts the rim
     and marks it with alarm scent. Fill a pit with the Rock tool, or excavators bring soil to known pits near the nest. */
  
  spiders:[],
  pits:[],
  /* v1.4 worldgen: terrain props (world/props.js); shade and pcov are rebuilt from them, propGone lists generated props since removed */
  props:[],
  propGone:[],
  propsDirty:false,
  shade:undefined,
  pcov:undefined,
  /* v1.5 underground (world/underground.js): buried things and their per-cell grids; ugAt, uAbs, uH, uM are rebuilt, never saved */
  ug:[],
  ugAt:null,
  uAbs:null,
  uH:null,
  uM:null,
  ugCh:[],
  ugChFull:false,
  ugDirty:false,
  webs:[],
  /* v1.7: honeypot repletes hanging from deep ceilings, sprouting seeds in a flooded harvester granary, the Keeper's beacon */
  repletes:[],
  sprouts:[],
  beacon:null,
  pmDirty:true,
  glAcc:0,
  headless:false   // headless: tests skip the alerts (UI: their log lines are timed by the wall clock)
};
export function logEvent(m){sim.events.push({t:sim.simT||0,m});if(sim.events.length>30)sim.events.shift();sim.evDirty=true}
/* v1.4: big-map colony scale. 1 on Small, Medium and Large (so they play exactly as before), SC/2 above that: 1.5 on XL,
   2 on XXL. Laying, brood room, role chambers, creatures and the rival grow with it, so an XXL colony can reach thousands. */
export const popB=()=>sim.SC>2?sim.SC/2:1;
export const SPC=()=>SPECIES[sim.col&&sim.col.species]||SPECIES.harvester,BIO=()=>BIOMES[sim.col&&sim.col.biome]||BIOMES.forest;
