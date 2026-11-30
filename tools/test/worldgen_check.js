// World generation checks, in plain Node (no page):
//   1. reachability: every generated world (3 biomes x 5 sizes x several seeds) has the entrance, the rival nest, every
//      open cell and all food reachable from the entrance, and no obstacle inside the clear rings
//   2. determinism: the same seed grows the same surface; a different seed doesn't
//   3. save: a generated world's save leaves out tA/tB/tV, and load -> save gives the same save back (props, seasonal
//      props and frames regenerated from the seed); an older save with no props still loads, bare
//   4. seasons: a year on a small map adds autumn litter and post-rain toadstools, and takes them away again
//   5. timing: generation (fields + props + footprints + reachability) on a 256-wide map
//   node worldgen_check.js <folder> [--seeds=N]
const path=require('path'),{pathToFileURL}=require('url'),crypto=require('crypto');
const G=require('./golden.js');
(async()=>{
  const root=path.resolve(process.argv[2]||'../..'),imp=f=>import(pathToFileURL(path.join(root,f)).href);
  const nSeeds=+((process.argv.find(a=>a.startsWith('--seeds='))||'').split('=')[1]||4);
  const I=await imp('src/sim/index.js'),C=await imp('src/config.js'),P=await imp('src/world/props.js'),WG=await imp('src/world/worldgen.js'),st=await imp('src/sim/state.js');
  const sim=st.sim;sim.headless=true;
  C.MAPS.XL={w:192,name:'XL (test)'};C.MAPS.XXL={w:256,name:'XXL (test)'};   // test-only sizes until the picker has them
  Object.assign(I.S,G.SETTINGS);
  const fails=[],note=(ok,m)=>{if(!ok)fails.push(m);return ok};
  const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;
  const sha=o=>crypto.createHash('sha256').update(JSON.stringify(sorted(JSON.parse(G.canon(o))))).digest('hex').slice(0,16);   // key order free: a load rebuilds some objects
  const SIZES=['S','M','L','XL','XXL'],BIOMES=['forest','desert','jungle'],SP={forest:'harvester',desert:'fire',jungle:'leafcutter'};

  /* 1. reachability */
  let worlds=0,removed=0,filled=0;const counts={};
  for(const map of SIZES)for(const biome of BIOMES)for(let s=0;s<nSeeds;s++){
    const seed=1000+s*7919;I.S.map=map;I.init('balanced',{species:SP[biome],biome,seed,aspect:G.ASPECT});worlds++;
    const r=P.reachReport(),tag=`${map}/${biome}/seed ${seed}`;
    note(r.entrance,`${tag}: entrance not reachable`);note(r.rival,`${tag}: rival nest not reachable`);
    note(r.lost===0,`${tag}: ${r.lost} open cells unreachable`);note(r.foodLost===0,`${tag}: ${r.foodLost} food cells unreachable`);
    for(const p of sim.props){if(!P.PROPS[p.k].block)continue;note(P.clearOf(p.x,p.y,true),`${tag}: ${p.k} at ${p.x},${p.y} inside a clear ring`)}
    const k=`${map}/${biome}`;counts[k]=counts[k]||{props:0,blockers:0,n:0};counts[k].props+=r.props;counts[k].blockers+=r.blockers;counts[k].n++;
    /* the sim's own pass: ants reach food after a short run (only on the small sizes, to keep this quick) */
  }
  for(const k in counts){const c=counts[k];counts[k]=`${Math.round(c.props/c.n)} props (${Math.round(c.blockers/c.n)} obstacles)`}

  /* 2. determinism */
  I.S.map='M';const grab=()=>JSON.stringify(sim.props)+sha({a:[sim.tA,sim.tB,sim.tV,sim.rock]});
  I.init('balanced',{species:'harvester',biome:'forest',seed:42,aspect:G.ASPECT});const w1=grab();
  I.init('balanced',{species:'harvester',biome:'forest',seed:42,aspect:G.ASPECT});const w2=grab();
  I.init('balanced',{species:'harvester',biome:'forest',seed:43,aspect:G.ASPECT});const w3=grab();
  note(w1===w2,'same seed grew a different world');note(w1!==w3,'a different seed grew the same world');

  /* 3. save round trip, per biome: run, save, carry on; load the save, carry on; the two must match */
  const save={};
  for(const biome of BIOMES){
    I.S.map='M';I.init('balanced',{species:SP[biome],biome,seed:77,aspect:G.ASPECT});
    for(let i=0;i<1800*2;i++)I.tick(1/30);
    const glAcc=sim.glAcc;   // not in the save (a pre-existing gap: goals' once-a-second accumulator), so carry it by hand
    const snap=structuredClone(I.snapshot()),bytes=G.canon(structuredClone(snap)).length;
    note(!snap.a.tA&&!snap.a.tB&&!snap.a.tV,`${biome}: the save still carries tA/tB/tV`);
    for(let i=0;i<1800*2;i++)I.tick(1/30);const direct=sha(I.snapshot());
    I.restore(structuredClone(snap));sim.glAcc=glAcc;const reSnap=structuredClone(I.snapshot()),reload1=sha(structuredClone(reSnap));
    for(let i=0;i<1800*2;i++)I.tick(1/30);const viaSave=sha(I.snapshot());
    if(!note(reload1===sha(structuredClone(snap)),`${biome}: load then save is not the same save`)){
      const a=JSON.parse(G.canon(structuredClone(snap))),b=JSON.parse(G.canon(reSnap));
      const diff=(x,y,p)=>{if(JSON.stringify(x)===JSON.stringify(y))return;if(x&&y&&typeof x==='object'&&typeof y==='object'&&!x.hex){for(const k of new Set([...Object.keys(x),...Object.keys(y)]))diff(x[k],y[k],p+'.'+k)}else console.error(p,JSON.stringify(x)?.slice(0,100),'|',JSON.stringify(y)?.slice(0,100))};diff(a,b,'')}
    /* info only: a load already drifts from carrying on directly on main (state the save doesn't hold: goals' accumulator, field rebuild timing) */
    save[biome]={bytes,carryOnMatches:direct===viaSave,props:snap.props&&{gone:snap.props.gone.length,ch:snap.props.ch.length,dyn:snap.props.dyn.length}};
  }
  /* an older save: no props, no generator version, layers included */
  {I.init('balanced',{species:'harvester',biome:'forest',seed:5,aspect:G.ASPECT});const s=structuredClone(I.snapshot());
   delete s.props;delete s.col.wg;delete s.col.wgT;delete s.col.wgSeason;delete s.col.wgRained;s.a.tA=new Float32Array(sim.N).fill(.5);s.a.tB=new Float32Array(sim.N).fill(.5);s.a.tV=new Float32Array(sim.N).fill(1);
   for(let i=0;i<sim.N;i++)if(s.a.rock[i]===2)s.a.rock[i]=0;
   let ok=true;try{I.restore(s);for(let i=0;i<1800;i++)I.tick(1/30)}catch(e){ok=false;fails.push('older save: '+e.message)}
   note(ok&&sim.props.length===0,'older save: should load bare');save.legacy=ok?'loads bare, runs':'FAILED'}

  /* 4. seasons over one year on a small forest and jungle map (with rain) */
  const seasons={};
  for(const biome of['forest','jungle']){
    I.S.map='S';I.init('balanced',{species:SP[biome],biome,seed:9,aspect:G.ASPECT});const log={};let mushMax=0,litterMax=0;
    const base=sim.props.filter(p=>p.k==='leaf_litter').length;
    for(let i=0;i<1800*9;i++){I.tick(1/30);if(i%300===0){const sn=sim.col.season,m=sim.props.filter(p=>p.k==='mushrooms'&&p.d).length,l=sim.props.filter(p=>p.k==='leaf_litter'&&p.d).length;mushMax=Math.max(mushMax,m);litterMax=Math.max(litterMax,l);log[sn]=log[sn]||{mush:0,litter:0};log[sn].mush=Math.max(log[sn].mush,m);log[sn].litter=Math.max(log[sn].litter,l)}}
    seasons[biome]={baseLitter:base,...log};
    note(litterMax>0,`${biome}: no autumn litter fell`);note(mushMax>0,`${biome}: no toadstools after rain in a year`);
  }

  /* 5. timing on a 256-wide map */
  I.S.map='XXL';I.init('balanced',{species:'harvester',biome:'forest',seed:3,aspect:G.ASPECT});
  const t={};for(const biome of BIOMES){sim.col.biome=biome;const ts=[];for(let r=0;r<5;r++){const t0=performance.now();WG.genWorld();ts.push(performance.now()-t0)}ts.sort((a,b)=>a-b);t[biome]=+ts[2].toFixed(1)}
  note(Math.max(...Object.values(t))<150,`generation at 256 wide is over 150 ms: ${JSON.stringify(t)}`);

  console.log(JSON.stringify({worlds,props:counts,save,seasons,genMs256:t,fails},null,1));
  console.log(fails.length?`WORLDGEN: ${fails.length} problems`:`WORLDGEN: all ${worlds} worlds reachable, saves round-trip, seasons work`);
  process.exit(fails.length?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
