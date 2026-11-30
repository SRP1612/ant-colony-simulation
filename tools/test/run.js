// Headless test harness for the ant sim. Usage: node run.js <folder> [quick]
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]);const quick=process.argv[3]==='quick';
const types={'.html':'text/html','.json':'application/json','.js':'text/javascript','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0])==='/'?'index.html':decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(b)})});
(async()=>{
  await new Promise(r=>srv.listen(0,r));const port=srv.address().port;
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new',args:['--autoplay-policy=no-user-gesture-required','--no-first-run']});
  const out={};
  br.on('disconnected',()=>console.error('BROWSER DISCONNECTED'));
  const run=async(name,fn)=>{console.error('start',name,new Date().toLocaleTimeString());let pg;try{pg=await br.newPage()}catch(e){console.error('newPage retry:',e.message);await new Promise(r=>setTimeout(r,1000));pg=await br.newPage()}pg.on('error',e=>console.error('PAGE CRASH',name,e.message));await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const errs=[];pg.on('pageerror',e=>errs.push('pageerror: '+e.message));pg.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
    await pg.goto(`http://localhost:${port}/index.html`,{waitUntil:'load'});await new Promise(r=>setTimeout(r,1500));
    let res;try{res=await fn(pg)}catch(e){res={harnessError:e.message}}
    out[name]={...res,errors:errs.slice(0,12)};await pg.close()};

  // 1. long fast-forward per species x biome: tick the sim directly, check sanity
  const combos=quick?[['harvester','forest']]:[['harvester','forest'],['leafcutter','jungle'],['fire','desert'],['harvester','desert'],['leafcutter','forest'],['fire','jungle']];
  for(const [sp,bi] of combos)await run(`ff_${sp}_${bi}`,pg=>pg.evaluate(async(sp,bi,mins)=>{
    const A=window.antsim;A.setSpeed(0);A.S.map='M';A.init('balanced',{species:sp,biome:bi});
    const DT=1/30,samples=[];let nan=0;const t0=performance.now();
    for(let m=0;m<mins;m++){for(let i=0;i<1800;i++)A.tick(DT);const s=A.state;
      for(const a of s.ants)if(!Number.isFinite(a.x)||!Number.isFinite(a.y))nan++;
      samples.push({min:m+1,ants:s.ants.length,food:Math.round(s.col.food),brood:s.brood.length,season:s.col.season,dis:+(s.col.disease||0).toFixed(2),rival:Math.round(s.rival.pop||0),ch:s.CH.filter(h=>h.cells.length).length});
      await new Promise(r=>setTimeout(r,0))}
    return{msPerSimMin:Math.round((performance.now()-t0)/mins),nanAnts:nan,samples:samples.filter((x,i)=>i%3===2||i===samples.length-1)}},sp,bi,quick?6:18));

  // 2. real-time perf on Large map at 16x, both views
  await run('perf_L_16x',pg=>pg.evaluate(async()=>{const A=window.antsim;A.S.autoSlow=false;A.S.map='L';A.init('lush',{species:'fire',biome:'jungle'});
    for(let i=0;i<1800*6;i++)A.tick(1/30); // grow the colony first
    A.setSpeed(16);const r={};for(const v of['S','U']){A.setView(v);await new Promise(r=>setTimeout(r,1500));const f=[];for(let k=0;k<6;k++){await new Promise(r=>setTimeout(r,1000));f.push({...A.perf})}r[v]=f}
    r.ants=A.state.ants.length;return r}));

  // 3. save/load round trip
  await run('saveload',pg=>pg.evaluate(async()=>{const A=window.antsim;A.setSpeed(0);for(let i=0;i<1800*3;i++)A.tick(1/30);
    const before=JSON.stringify({n:A.state.ants.length,f:Math.round(A.state.col.food),t:Math.round(A.state.simT),ch:A.state.CH.length,b:A.state.brood.length});
    await A.saveSlot(1);A.init('drought',{species:'fire',biome:'desert'});await A.loadSlot(1);
    const after=JSON.stringify({n:A.state.ants.length,f:Math.round(A.state.col.food),t:Math.round(A.state.simT),ch:A.state.CH.length,b:A.state.brood.length});
    for(let i=0;i<1800;i++)A.tick(1/30);return{before,after,match:before===after,antsAfterMinute:A.state.ants.length,species:A.state.col.species}}));

  // 3a. goals: fast-forward until a milestone completes, hand-carve one, and check they survive save/load (and old/damaged saves still load)
  await run('goals',pg=>pg.evaluate(async()=>{const A=window.antsim;A.setSpeed(0);A.S.map='S';A.init('balanced',{species:'harvester',biome:'forest'});
    for(let i=0;i<1800*4;i++)A.tick(1/30);
    const s=A.state,W=s.W,y=Math.round(s.H*.45);for(let x=4;x<40;x++)A.handCarve(x,y,x===4);for(let i=0;i<60;i++)A.tick(1/30);
    const before=A.goals.done,ids=Object.keys(before).sort();
    await A.saveSlot(2);A.init('drought',{species:'fire',biome:'desert'});for(let i=0;i<60;i++)A.tick(1/30);const afterInit=Object.keys(A.goals.done).length;
    await A.loadSlot(2);for(let i=0;i<60;i++)A.tick(1/30);const after=A.goals.done;
    const same=ids.length>0&&ids.every(k=>after[k]===before[k]);
    const d=A.snapshot();delete d.col.goals;let oldOk=true;try{A.restoreForTest(d);for(let i=0;i<60;i++)A.tick(1/30)}catch(e){oldOk=e.message}
    const d2=A.snapshot();d2.col.goals={done:{forage:'x',carve:12,bogus:3},m:'junk'};let badOk=true;try{A.restoreForTest(d2)}catch(e){badOk=e.message}
    return{done:ids,total:A.goals.total,afterInit,match:same,oldSaveLoads:oldOk,damagedGoalsLoad:badOk,cleaned:A.goals.done,badge:document.querySelector('#goalsN').textContent}}));

  // 3b. cave in every core chamber with the Block tool, then keep running (used to crash: null fields)
  await run('cavein_all',pg=>pg.evaluate(async()=>{const A=window.antsim;A.setSpeed(0);for(let i=0;i<1800;i++)A.tick(1/30);
    const s=A.state,W=s.W;let blocked=0;for(let c=0;c<5;c++)for(const i of s.CH[c].cells.slice()){A.blockCell(i%W,(i/W)|0);blocked++}
    let err=null;try{for(let i=0;i<1800*2;i++)A.tick(1/30)}catch(e){err=e.message}
    let nan=0;for(const a of A.state.ants)if(!Number.isFinite(a.x)||!Number.isFinite(a.y))nan++;for(const b of A.state.brood)if(!Number.isFinite(b.x))nan++;
    return{blocked,err,nan,ants:A.state.ants.length}}));

  // 3c. a damaged save must be refused without touching the running colony
  await run('bad_save',pg=>pg.evaluate(async()=>{const A=window.antsim;A.setSpeed(0);for(let i=0;i<600;i++)A.tick(1/30);
    const n0=A.state.ants.length,W0=A.state.W;let refused=false;
    try{const d=A.snapshot();d.aphids=undefined;d.a.soil=new Uint8Array(5);A.restoreForTest?A.restoreForTest(d):null}catch(e){refused=true}
    let err=null;try{for(let i=0;i<600;i++)A.tick(1/30)}catch(e){err=e.message}
    return{refused,err,sameColony:A.state.W===W0,ants:[n0,A.state.ants.length]}}));

  // 4. screenshot both views
  await run('shots',async pg=>{const A='window.antsim';await pg.evaluate(()=>{for(let i=0;i<1800*2;i++)window.antsim.tick(1/30)});await new Promise(r=>setTimeout(r,800));
    await pg.screenshot({path:path.join(__dirname,'shot_surface.png')});await pg.evaluate(()=>window.antsim.setView('U'));await new Promise(r=>setTimeout(r,1200));
    await pg.screenshot({path:path.join(__dirname,'shot_under.png')});return{ok:true}});

  console.log(JSON.stringify(out,null,1));await br.close();srv.close();
})();
