// v1.5 rival balance: long headless games in plain Node (one worker thread per game), Balanced settings, no player input.
// For each game: rival and player population over time, raids each way (size, losses, food stolen or looted), skirmishes,
// when the rival was first defeated, refounds. Behind handoff/rival_balance.md.
//   node rival_balance.js <folder> [--maps L,XL,XXL] [--seeds 1,2,3] [--years 3] [--aggr 30] [--preset balanced] [--set reserve=0,haul=0] [--json out.json] [--threads 12]
const path=require('path'),fs=require('fs'),os=require('os'),{pathToFileURL}=require('url'),{Worker,isMainThread,workerData,parentPort}=require('worker_threads');
const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d};
const COMBOS=[['harvester','forest'],['leafcutter','jungle'],['fire','desert']];
const YEAR=540,DT=1/30;

if(isMainThread)(async()=>{
  const root=path.resolve(process.argv[2]||'../..'),maps=arg('--maps','L,XL,XXL').split(','),seeds=arg('--seeds','1,2,3').split(',').map(Number),years=+arg('--years','3');
  const aggr=+arg('--aggr','30'),preset=arg('--preset','balanced'),set=arg('--set',''),out=arg('--json',null),threads=+arg('--threads',Math.max(2,os.cpus().length-2));
  const jobs=[];for(const map of maps)for(const [species,biome] of COMBOS)for(const seed of seeds)jobs.push({root,map,species,biome,seed,years,aggr,preset,set});
  const res=[];let next=0;const t0=Date.now();
  await Promise.all(Array.from({length:Math.min(threads,jobs.length)},async()=>{
    while(next<jobs.length){const j=jobs[next++];
      const r=await new Promise(res=>{const w=new Worker(__filename,{workerData:j});w.once('message',res);w.once('error',e=>res({...j,error:e.stack||String(e)}))});
      res.push(r);console.error(r.error?`${j.map} ${j.species} ${j.seed} ERROR ${r.error}`:line(r));
    }
  }));
  res.sort((a,b)=>jobs.findIndex(j=>j.map===a.map&&j.species===a.species&&j.seed===a.seed)-jobs.findIndex(j=>j.map===b.map&&j.species===b.species&&j.seed===b.seed));
  if(out)fs.writeFileSync(out,JSON.stringify(res,null,1));
  console.log(table(res,years));console.error(`${((Date.now()-t0)/1000).toFixed(0)} s`);
})();
else(async()=>{
  const j=workerData,U=p=>pathToFileURL(path.join(j.root,p)).href;
  const {api,sim}=await import(U('src/sim/index.js'));
  if(j.set){const {RIVAL}=await import(U('src/sim/rival.js'));for(const kv of j.set.split(',')){const [k,v]=kv.split('=');if(!(k in RIVAL))throw new Error('no RIVAL.'+k);RIVAL[k]=+v}}   // tuning experiments
  api.headless=true;Object.assign(api.S,{foodRate:40,decay:40,moist:25,aggr:j.aggr,season:'auto',predators:true,speed:1,map:j.map});
  api.init(j.preset,{species:j.species,biome:j.biome,seed:j.seed,aspect:1.8});
  const R=()=>sim.rival,samples=[],raidsIn=[],raidsOut=[];let curIn=null,curOut=null,firstDefeat=null,defeatT=[],t0=Date.now(),lastDef=0;
  const ticks=Math.round(j.years*YEAR/DT);
  for(let i=1;i<=ticks;i++){
    api.tick(DT);
    if(i%15)continue;
    const r=R(),c=sim.col;
    if(r.raidOn)curIn=r.raidOn;else if(curIn){raidsIn.push({t:Math.round(curIn.t0),n:curIn.n,lost:curIn.lost,stole:Math.round(curIn.stole)});curIn=null}
    if(c.raid)curOut=c.raid;else if(curOut){raidsOut.push({t:Math.round(curOut.t0),n:curOut.n,kills:curOut.kills,loot:Math.round(curOut.loot)});curOut=null}
    if(r.defeats>lastDef){lastDef=r.defeats;defeatT.push(Math.round(sim.simT));if(firstDefeat===null)firstDefeat=Math.round(sim.simT)}
    if(i%1800===0)samples.push({min:i/1800,ants:sim.ants.length,soldiers:sim.ants.filter(a=>a.role==='soldier').length,food:Math.round(c.food),rpop:Math.round(r.pop),rout:sim.rivals.length,rfood:Math.round(r.food),morale:+r.morale.toFixed(2),defeated:!!r.defeated,
      raidsIn:r.raids,raidsOut:c.raidsOut,skirm:r.skirm,lostR:r.lostR,lostP:r.lostP,stolen:Math.round(c.stolen),loot:Math.round(c.loot),nests:r.nests?r.nests:undefined});
  }
  const r=R(),c=sim.col;
  parentPort.postMessage({map:j.map,species:j.species,biome:j.biome,seed:j.seed,years:j.years,ms:Date.now()-t0,firstDefeat,defeatT,defeats:r.defeats,refounds:r.refounds,
    raidsIn,raidsOut,skirm:r.skirm,lostR:r.lostR,lostP:r.lostP,stolen:Math.round(c.stolen),loot:Math.round(c.loot),ants:sim.ants.length,queen:!!c.queen&&c.queen.energy>0,samples});
})();
function popAt(r,min){const s=r.samples.find(x=>x.min===min)||r.samples[r.samples.length-1];return s}
function line(r){const y=m=>{const s=popAt(r,m);return s?`${s.ants}/${s.defeated?'x':s.rpop}`:'-'};
  return `${r.map.padEnd(3)} ${r.species.padEnd(10)} ${String(r.seed).padEnd(3)} y1 ${y(9)} y2 ${y(18)} y3 ${y(27)}  firstDefeat ${r.firstDefeat===null?'never':(r.firstDefeat/YEAR).toFixed(2)+'y'} defeats ${r.defeats} raidsIn ${r.raidsIn.length} (stole ${r.stolen}) raidsOut ${r.raidsOut.length} skirm ${r.skirm} ${Math.round(r.ms/1000)}s`}
function table(res,years){
  const L=['| map | species | seed | player / rival at y1 | y2 | y3 | first defeat (years) | defeats | rival raids (food stolen) | your raids (kills) | skirmishes |','|---|---|---|---|---|---|---|---|---|---|---|'];
  for(const r of res){if(r.error){L.push(`| ${r.map} | ${r.species} | ${r.seed} | error | | | | | | | |`);continue}
    const y=m=>{const s=popAt(r,m);return s?`${s.ants} / ${s.defeated?'—':s.rpop}`:'-'};
    L.push(`| ${r.map} | ${r.species} | ${r.seed} | ${y(9)} | ${y(18)} | ${years>=3?y(27):'-'} | ${r.firstDefeat===null?'never':(r.firstDefeat/YEAR).toFixed(2)} | ${r.defeats} | ${r.raidsIn.length} (${r.stolen}) | ${r.raidsOut.length} (${r.raidsOut.reduce((s,x)=>s+x.kills,0)}) | ${r.skirm} |`)}
  return L.join('\n');
}
module.exports={table};
