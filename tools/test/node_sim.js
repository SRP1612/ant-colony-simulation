// Runs the simulation in plain Node, with no page: proof that src/sim/ imports without document, canvas or
// AudioContext, and that a seed grows the same colony as in the browser (the golden hashes in golden.json).
//   node node_sim.js <folder>        every golden case, each in its own worker thread (a fresh module graph)
const path=require('path'),{pathToFileURL}=require('url'),{Worker,isMainThread,workerData,parentPort}=require('worker_threads');
const G=require('./golden.js');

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
  console.log(bad?`NODE SIM: ${bad} of ${res.length} cases failed`:`NODE SIM: all ${res.length} golden cases match (${((Date.now()-t0)/1000).toFixed(1)} s)`);
  process.exit(bad?1:0);
})();
else(async()=>{
  const {entry,c}=workerData;
  for(const g of ['document','window','AudioContext','HTMLCanvasElement'])if(g in globalThis)throw new Error(`${g} exists in Node: the test would not prove anything`);
  const {api}=await import(entry);const t0=Date.now();
  const r=G.runCase(api,c,G.TICKS,G.SETTINGS,G.ASPECT);
  parentPort.postMessage({name:c.name,hash:G.sha256(r.text),ants:r.ants,ms:Date.now()-t0});
})();
