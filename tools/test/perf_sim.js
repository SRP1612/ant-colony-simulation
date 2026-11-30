// Times the simulation's tick phases in plain Node, for handoff/perf_baseline.md. Uses V8's sampling CPU profiler
// (node:inspector) and adds up self time by function, then by phase. Not part of run.js: it takes a few minutes.
//   node perf_sim.js <folder> [--ticks 900] [--json out.json]
// Each case: a seeded colony on map L (128 wide) or XL (256 wide, a map that only this test adds), grown to a target
// ant count by adding workers (copies of the roles already in the colony), settled, then profiled at 1x speed.
const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url'),inspector=require('inspector');
const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d};
const root=path.resolve(process.argv[2]||'../..'),TICKS=+arg('--ticks',900),OUT=arg('--json',null);
const SETTINGS={foodRate:60,decay:40,moist:25,speed:1,aggr:30,season:'auto',predators:true,overlay:true};
const CASES=arg('--cases',null)?arg('--cases').split(',').map(s=>{const [map,n]=s.split(':');return{map,n:+n}}):[];if(!CASES.length)for(const map of ['L','XL','XXL'])for(const n of [300,1000,3000])CASES.push({map,n});

// function -> phase. Anything not listed is "other" and is shown by name in the top list.
const PHASE={
  'fields/BFS':['bfs','buildFields','chooseNursery','nurseries','capOf'],
  'pheromone diffusion':['pher','diffuse','evap','waterStep','burstAlarm'],
  'ant updates':['updS','moveS','brainU','uMove','sense','steer','turnTo','tryFood','tryAphid','tendStep','stepField','stepGreedy','wanderAny','wanderIn','idleIn','setMove','toSurface','toUnder','corpseDuty','placeBrood','feedQueen','die','mkAnt','tick'],
  'neighbour searches':['encounters','engage','fight','recordFight','findPrey','preyLone','predContact','catchAnt','assignFillers'],
  'colony/roles/dig':['colony','assignRole','neededRole','setRole','planDig','nextDig','dig','findWiden','expand','tunnelPlan','relocate','stability','cv1','pickCell','nearAir','heap'],
  'creatures/predators/rival':['aphidTick','beetleTick','wormTick','predatorTick','spiderStep','spMove','spinWeb','pitCheck','pitHeld','fillPit','fillPitAt','buildPMask','rivalTick','updR','raidS'],
  'math/rng':['rnd','dsin','dcos','datan2','datan','dexp','dkSin','dkCos','pow2','clamp','mix'],
};
const phaseOf={};for(const [p,fs_] of Object.entries(PHASE))for(const f of fs_)phaseOf[f]=p;

function post(s,m,p){return new Promise((res,rej)=>s.post(m,p||{},(e,r)=>e?rej(e):res(r)))}
function selfTimes(profile){
  // self time per node = samples hitting it * sample interval
  const byId=new Map(profile.nodes.map(n=>[n.id,n])),hits=new Map();
  for(const id of profile.samples)hits.set(id,(hits.get(id)||0)+1);
  const dt=(profile.endTime-profile.startTime)/1000/profile.samples.length,out={};
  for(const [id,h] of hits){const n=byId.get(id),cf=n.callFrame;const file=cf.url?cf.url.split('/src/')[1]||path.basename(cf.url):'';
    const name=cf.functionName||(file?'(anonymous)':cf.url?'(anonymous)':'('+(cf.functionName||'native/gc/idle')+')');
    const key=name==='(garbage collector)'||name==='(program)'||name==='(idle)'?name:file?`${name} [${file}]`:name;out[key]=(out[key]||0)+h*dt}
  return out;
}

(async()=>{
  const mod=f=>import(pathToFileURL(path.join(root,'src',f)).href);
  const {api,sim,MAPS}=await mod('sim/index.js');const {mkAnt}=await mod('sim/ants.js');const {pickCell}=await mod('world/terrain.js');const {buildFields}=await mod('sim/fields.js');
  if(!MAPS.XL)MAPS.XL={w:192,name:'XL (test only)'};if(!MAPS.XXL)MAPS.XXL={w:256,name:'XXL (test only)'};   // phase 1 had no XL/XXL (its XL was 256 wide)
  const S=api.S;api.headless=true;
  const s=new inspector.Session();s.connect();await post(s,'Profiler.enable');await post(s,'Profiler.setSamplingInterval',{interval:200});
  const results=[];
  for(const c of CASES){
    Object.assign(S,SETTINGS,{map:c.map});api.init('balanced',{seed:20261130,species:'harvester',biome:'forest',aspect:1.8});
    const top=()=>{const pool=sim.ants.filter(a=>a.role!=='queen'&&a.role!=='alate');let k=0;
      while(sim.ants.length<c.n){const p=pool[k++%pool.length],ci=sim.CH.length?pickCell(1+(k%(sim.CH.length-1))):0;
        const a=mkAnt(p.role,p.caste,ci%sim.W,(ci/sim.W)|0,Math.random()*200);a.energy=1;a.life=1e6;
        // like toSurface() in ants.js: about half of the new foragers and scouts start out of the nest, so the surface
        // gets its share at once (on XL the walk up from the chambers takes longer than the settle period)
        if((a.role==='forager'||a.role==='scout')&&Math.random()<.5){a.L='S';a.x=sim.ex+.5+(Math.random()-.5);a.y=sim.ey+.5+(Math.random()-.5);a.ang=Math.random()*6.283;a.hs=1;a.fs=0;a.timer=0;a.st='out';a.dumpR=2.5+Math.random()*4}}};
    for(let i=0;i<300;i++)api.tick(1/30);top();
    for(let i=0;i<900;i++){api.tick(1/30);if(i%150===0){top();sim.col.food=Math.max(sim.col.food,400)}}   // settle: ants spread out to their jobs
    top();sim.col.food=Math.max(sim.col.food,400);
    const n0=sim.ants.length,surf0=sim.ants.filter(a=>a.L==='S').length;
    await post(s,'Profiler.start');const t0=process.hrtime.bigint();
    let builds=0,lb=sim.lastBuild;
    const tick=[];for(let i=0;i<TICKS;i++){const a=process.hrtime.bigint();api.tick(1/30);tick.push(Number(process.hrtime.bigint()-a)/1e6);if(sim.lastBuild!==lb){builds++;lb=sim.lastBuild}}
    const wall=Number(process.hrtime.bigint()-t0)/1e6;const {profile}=await post(s,'Profiler.stop');
    const st=selfTimes(profile);let total=0;for(const v of Object.values(st))total+=v;
    const phases={};for(const [k,v] of Object.entries(st)){const fn=k.split(' [')[0];const p=phaseOf[fn]||(k.startsWith('(garbage')?'GC':k.startsWith('(program')||k.startsWith('(idle')?'runtime/idle':'other');phases[p]=(phases[p]||0)+v}
    // one field rebuild (every BFS), timed directly: rebuilds are rare but each is a spike
    const fb=[];for(let i=0;i<30;i++){const t=process.hrtime.bigint();buildFields();fb.push(Number(process.hrtime.bigint()-t)/1e6)}fb.sort((a,b)=>a-b);
    const nf=Object.values(sim.fields).filter(Boolean).length;
    tick.sort((a,b)=>a-b);
    const r={map:c.map,W:sim.W,H:sim.H,target:c.n,ants:n0,antsEnd:sim.ants.length,surface:surf0,chambers:sim.CH.length,ticks:TICKS,fieldRebuilds:builds,fieldsPerRebuild:nf,msPerRebuild:+fb[15].toFixed(3),
      msPerTick:+(wall/TICKS).toFixed(3),p50:+tick[TICKS>>1].toFixed(3),p95:+tick[Math.floor(TICKS*.95)].toFixed(3),max:+tick[TICKS-1].toFixed(3),
      phasesMsPerTick:Object.fromEntries(Object.entries(phases).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[k,+(v/TICKS).toFixed(4)])),
      topFunctionsMsPerTick:Object.fromEntries(Object.entries(st).sort((a,b)=>b[1]-a[1]).slice(0,14).map(([k,v])=>[k,+(v/TICKS).toFixed(4)]))};
    results.push(r);
    console.error(`${c.map} ${sim.W}x${sim.H} ants ${n0} (${surf0} on surface): ${r.msPerTick} ms/tick (p95 ${r.p95}, max ${r.max}); ${builds} field rebuilds, ${r.msPerRebuild} ms each (${nf} BFS)`);
    for(const [k,v] of Object.entries(r.phasesMsPerTick))console.error(`   ${k.padEnd(26)} ${v.toFixed(3)} ms`);
  }
  await post(s,'Profiler.disable');s.disconnect();
  const out=JSON.stringify({node:process.version,cpu:require('os').cpus()[0].model,settings:SETTINGS,results},null,1);
  if(OUT)fs.writeFileSync(OUT,out);else console.log(out);
})().catch(e=>{console.error(e);process.exit(1)});
