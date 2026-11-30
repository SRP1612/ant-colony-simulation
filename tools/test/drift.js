// v1.5 save/load drift test: from a seed, run N ticks and save (the real packed slot record, savefile.js); then
//   A: just carry on for M ticks,
//   B: load the save and carry on for M ticks,
//   C: load the very same save object again and carry on for M ticks.
// The three whole snapshots (golden.js canon, including the resume state `run` and `F`) must hash the same.
// Then the same save with `run` and `F` removed (a v1.4 save) must still load and run.
// The same driftCase() runs in plain Node (node_sim.js, every case), in the page with the sim on the page
// (run.js, ?worker=0) and with the sim in its worker (run.js and wk_check.js, ?worker=1).
//   node drift.js <folder>            the Node cases on their own
const path=require('path'),{pathToFileURL}=require('url');
const G=require('./golden.js');

// Each case starts at a different point, on a different map, so the save lands mid-raid, mid-dig, mid-fight and so on.
const CASES=[
  {name:'drift_M_harvester_forest',seed:1,species:'harvester',biome:'forest',map:'M',N:5400,M:1800},
  {name:'drift_M_leafcutter_jungle',seed:20261129,species:'leafcutter',biome:'jungle',map:'M',N:9000,M:1800},
  {name:'drift_M_fire_desert',seed:0xC0FFEE,species:'fire',biome:'desert',map:'M',N:7000,M:1800},
  {name:'drift_S_fire_jungle',seed:5,species:'fire',biome:'jungle',map:'S',N:12000,M:1800},
  {name:'drift_L_harvester_desert',seed:7,species:'harvester',biome:'desert',map:'L',N:9000,M:1500},
  {name:'drift_XL_fire_forest',seed:3,species:'fire',biome:'forest',map:'XL',N:9000,M:1200},
  {name:'drift_XXL_harvester_jungle',seed:9,species:'harvester',biome:'jungle',map:'XXL',N:6000,M:900}
];
const BROWSER=CASES.filter(c=>/_(M|S)_/.test(c.name)).slice(0,2);   // fewer in the browser: each tick there is slower

// io: {init(c), tick(n), rec() -> packed record, unpack(rec) -> save, restore(d), snap() -> snapshot, hash(text)}; all may be async.
// Runs in Node and, through toString(), in the page. Returns {a,b,c,old,match}.
async function driftCase(io,c,canon){
  await io.init(c);await io.tick(c.N);
  const rec=await io.rec(),t0=Date.now();
  const run=async()=>{await io.tick(c.M);return io.hash(canon(await io.snap(),true))};
  const a=await run();
  const d=await io.unpack(rec);await io.restore(d);const b=await run();
  await io.restore(d);const cc=await run();   // the same save object again: the first load must not have changed it
  let old='ok';try{const d=await io.unpack(rec);delete d.run;delete d.F;await io.restore(d);await io.tick(300);const s=await io.snap();if(!s.ants.length)old='no ants'}catch(e){old=String(e&&e.message||e)}
  return{a,b,c:cc,old,match:a===b&&b===cc&&old==='ok',ms:Date.now()-t0};
}

// the page side: local mode ticks the sim directly; worker mode goes through the bridge's queries and commands
async function runInPage(pg,c,worker){
  return pg.evaluate(async(c,settings,aspect,canonSrc,driftSrc,worker)=>{
    const canon=eval('('+canonSrc+')'),driftCase=eval('('+driftSrc+')');
    const A=window.antsim,B=await import('/src/bridge.js'),SF=await import('/src/sim/savefile.js');
    A.setSpeed(0);A.headless=true;
    const hash=async t=>{const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return[...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('')};
    const io={hash,unpack:r=>SF.unpackSave(r),
      async init(c){Object.assign(A.S,settings,{map:c.map});B.cmd('settings',{...settings,map:c.map,speed:A.S.speed});B.cmd('init','balanced',{species:c.species,biome:c.biome,seed:c.seed,aspect})},
      async tick(n){if(worker){for(let k=0;k<n;k+=600)await B.query('tick',{n:Math.min(600,n-k),dt:1/30})}else for(let i=0;i<n;i++)A.tick(1/30)},
      rec:()=>B.getSaveRecord(),snap:()=>worker?B.query('snapshot',{}):A.snapshot(),
      async restore(d){B.restoreSave(d);if(worker)await B.query('summary',{})}};   // the query's answer comes after the restore is done
    if(!worker&&A.mode.worker)throw new Error('the page runs the sim in a worker');
    if(worker&&!A.mode.worker)throw new Error('the page does not run the sim in a worker');
    return driftCase(io,c,canon);
  },c,G.SETTINGS,G.ASPECT,G.canon.toString(),driftCase.toString(),!!worker);
}

// the Node side, given the sim modules
async function runInNode(root,c){
  const U=p=>pathToFileURL(path.join(root,p)).href;
  const {api,snapshot,restore}=await import(U('src/sim/index.js')),SF=await import(U('src/sim/savefile.js'));
  const io={hash:G.sha256,unpack:r=>SF.unpackSave(r),snap:()=>snapshot(),rec:()=>SF.packSave(snapshot()),restore:d=>restore(d),
    init(c){api.headless=true;Object.assign(api.S,G.SETTINGS,{map:c.map});api.init('balanced',{species:c.species,biome:c.biome,seed:c.seed,aspect:G.ASPECT})},
    tick(n){for(let i=0;i<n;i++)api.tick(1/30)}};
  return driftCase(io,c,G.canon);
}
module.exports={CASES,BROWSER,driftCase,runInPage,runInNode};

if(require.main===module)(async()=>{
  const root=path.resolve(process.argv[2]||'../..');let bad=0;
  for(const c of CASES){const r=await runInNode(root,c);if(!r.match)bad++;console.error(c.name,r.match?'identical':'DRIFT',r.a.slice(0,12),r.b.slice(0,12),r.c.slice(0,12),'old save:',r.old,`${r.ms} ms`)}
  console.log(bad?`DRIFT: ${bad} of ${CASES.length} cases differ`:`DRIFT: all ${CASES.length} cases continue identically after a load`);process.exit(bad?1:0);
})();
