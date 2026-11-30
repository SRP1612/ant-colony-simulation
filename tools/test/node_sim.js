// Runs the simulation in plain Node, with no page: proof that src/sim/ imports without document, canvas or
// AudioContext, and that a seed grows the same colony as in the browser (the golden hashes in golden.json).
//   node node_sim.js <folder>        every golden case, each in its own worker thread (a fresh module graph)
const path=require('path'),{pathToFileURL}=require('url'),{Worker,isMainThread,workerData,parentPort}=require('worker_threads');
const G=require('./golden.js'),D=require('./drift.js');   // v1.5: the save/load drift cases run here too

if(isMainThread)(async()=>{
  const root=path.resolve(process.argv[2]||'../..'),entry=pathToFileURL(path.join(root,'src/sim/index.js')).href;
  const t0=Date.now();let bad=0;
  const res=await Promise.all(G.CASES.map(c=>new Promise(res=>{
    const w=new Worker(__filename,{workerData:{entry,c}});
    w.once('message',res);w.once('error',e=>res({name:c.name,error:e.stack||String(e)}));
  })));
  for(const r of res){
    if(r.error){bad++;console.error(r.name,'ERROR',r.error);continue}
    const cmp=G.compare(r.name,r.hash);if(!cmp.match)bad++;
    console.error(r.name,r.hash.slice(0,16),cmp.match?'match':'MISMATCH (want '+cmp.want.slice(0,16)+')',`${r.ms} ms`,r.ants,'ants');
  }
  // v1.5: save -> load -> continue must run exactly like just continuing (drift.js)
  const dres=await Promise.all(D.CASES.map(c=>new Promise(res=>{
    const w=new Worker(__filename,{workerData:{root,drift:c}});
    w.once('message',res);w.once('error',e=>res({name:c.name,error:e.stack||String(e)}));
  })));
  let dbad=0;
  for(const r of dres){if(r.error||!r.match)dbad++;console.error(r.name,r.error?'ERROR '+r.error:r.match?'identical after a load':'DRIFT',r.error?'':`${r.a.slice(0,12)} ${r.b.slice(0,12)} ${r.c.slice(0,12)} old save: ${r.old}`)}
  console.log(bad?`NODE SIM: ${bad} of ${res.length} cases failed`:`NODE SIM: all ${res.length} golden cases match (${((Date.now()-t0)/1000).toFixed(1)} s)`);
  console.log(dbad?`NODE DRIFT: ${dbad} of ${dres.length} cases differ after a load`:`NODE DRIFT: all ${dres.length} cases continue identically after a load`);
  process.exit(bad||dbad?1:0);
})();
else(async()=>{
  if(workerData.drift){const r=await D.runInNode(workerData.root,workerData.drift);parentPort.postMessage({name:workerData.drift.name,...r});return}
  const {entry,c}=workerData;
  for(const g of ['document','window','AudioContext','HTMLCanvasElement'])if(g in globalThis)throw new Error(`${g} exists in Node: the test would not prove anything`);
  const {api}=await import(entry);const t0=Date.now();
  const r=G.runCase(api,c,G.TICKS,G.SETTINGS,G.ASPECT);
  parentPort.postMessage({name:c.name,hash:G.sha256(r.text),ants:r.ants,ms:Date.now()-t0});
})();
