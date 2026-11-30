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
  await run('perf_L_16x',pg=>pg.evaluate(async()=>{const A=window.antsim;A.S.map='L';A.init('lush',{species:'fire',biome:'jungle'});
    for(let i=0;i<1800*6;i++)A.tick(1/30); // grow the colony first
    A.setSpeed(16);const r={};for(const v of['S','U']){A.setView(v);await new Promise(r=>setTimeout(r,1500));const f=[];for(let k=0;k<6;k++){await new Promise(r=>setTimeout(r,1000));f.push({...A.perf})}r[v]=f}
    r.ants=A.state.ants.length;return r}));

  // 3. save/load round trip
  await run('saveload',pg=>pg.evaluate(async()=>{const A=window.antsim;A.setSpeed(0);for(let i=0;i<1800*3;i++)A.tick(1/30);
    const before=JSON.stringify({n:A.state.ants.length,f:Math.round(A.state.col.food),t:Math.round(A.state.simT),ch:A.state.CH.length,b:A.state.brood.length});
    await A.saveSlot(1);A.init('drought',{species:'fire',biome:'desert'});await A.loadSlot(1);
    const after=JSON.stringify({n:A.state.ants.length,f:Math.round(A.state.col.food),t:Math.round(A.state.simT),ch:A.state.CH.length,b:A.state.brood.length});
    for(let i=0;i<1800;i++)A.tick(1/30);return{before,after,match:before===after,antsAfterMinute:A.state.ants.length,species:A.state.col.species}}));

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

  // 3d. soundscape: unlock audio, flip views, mute/unmute, run a fight-heavy colony at 16x; voices bounded, no ambience leaks, no clipping
  await run('sound',pg=>pg.evaluate(async()=>{const A=window.antsim,AM=A.audio,sl=ms=>new Promise(r=>setTimeout(r,ms)),r={};
    /* offline: each bed (pack or built-in) at full level, plus a few of its chirps, before the master chain */
    r.beds={};for(const k of AM.AMB_KEYS){const def=AM._bedDef(k);if(!def)continue;const keep={ctx:AM.ctx,_amb:AM._amb,_ambNoise:AM._ambNoise,_beds:AM._beds};
      const off=new OfflineAudioContext(2,44100*4,44100);AM.ctx=off;AM._beds=[];AM._amb=off.createGain();AM._amb.connect(off.destination);
      const nb=off.createBuffer(1,44100*4,44100),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;AM._ambNoise=nb;AM.noiseBuf=AM.noiseBuf||nb;
      let b;try{b=AM._bedBuild(k,def);b.gain.gain.value=1;def.chirps.forEach((ch,i)=>{for(const L of ch.recipe)for(let q=0;q<L.repeat;q++)AM._voice(L,.5+i*.6+L.delay+q*(L.dur+L.gap),1,1,b.gain,.5)})}finally{Object.assign(AM,keep)}
      const buf=await off.startRendering();let pk=0,ss=0;const ch0=buf.getChannelData(0);for(let i=0;i<ch0.length;i++){const v=Math.abs(ch0[i]);if(v>pk)pk=v;ss+=v*v}
      AM.voices=Math.max(0,AM.voices);r.beds[k]={peak:+pk.toFixed(3),rms:+Math.sqrt(ss/ch0.length).toFixed(4)}}
    AM.voices=0;
    A.S.aggr=100;A.S.map='M';A.init('turf',{species:'fire',biome:'jungle'});A.setSpeed(0);for(let i=0;i<1800*4;i++)A.tick(1/30);
    if(!A.S.sound)document.getElementById('sndToggle').click();AM.unlock();await sl(600);r.state=AM.ctx&&AM.ctx.state;
    const an=AM.ctx.createAnalyser();an.fftSize=2048;AM.master.connect(an);const td=new Float32Array(an.fftSize);let peak=0,clipN=0;
    const meter=()=>{an.getFloatTimeDomainData(td);for(const v of td){const a=Math.abs(v);if(a>peak)peak=a;if(a>=.99)clipN++}};
    /* beds alone (paused sim): surface, then underground */
    await sl(2500);peak=0;for(let i=0;i<20;i++){meter();await sl(50)}r.bedPeakS=+peak.toFixed(3);r.nodesS=AM.ambNodes();
    A.setView('U');await sl(2500);peak=0;for(let i=0;i<20;i++){meter();await sl(50)}r.bedPeakU=+peak.toFixed(3);r.nodesU=AM.ambNodes();r.bedsU=AM._beds.map(b=>b.key+(b.dying?'(dying)':''));
    /* mute suspends the context; unmute resumes */
    document.getElementById('sndToggle').click();await sl(700);r.mutedState=AM.ctx.state;document.getElementById('sndToggle').click();await sl(500);r.unmutedState=AM.ctx.state;
    /* fight-heavy 16x run with view flips and a rainburst */
    const c0=AM.counts.fightStart||0,a0=AM.counts.alarm||0;A.setSpeed(16);let maxV=0;const nodes=[];peak=0;clipN=0;
    for(let s=0;s<30;s++){for(let i=0;i<10;i++){meter();maxV=Math.max(maxV,AM.voices);await sl(100)}nodes.push(AM.ambNodes());
      if(s%5===2)A.setView(s%10===2?'S':'U');if(s===8)document.getElementById('tRain').click();if(s%7===3)A.launchRaid&&A.launchRaid()}
    A.setSpeed(0);r.fightPeak=+peak.toFixed(3);r.clipSamples=clipN;r.maxVoices=maxV;r.voiceCap=AM.MAXV;r.nodes=nodes;
    r.fightStarts=(AM.counts.fightStart||0)-c0;r.alarmsFromFights=(AM.counts.alarm||0)-a0;r.victories=AM.counts.victory||0;r.ambVol=AM.ambVol;r.vol=AM.vol;
    let nan=0;for(const a of A.state.ants)if(!Number.isFinite(a.x)||!Number.isFinite(a.y))nan++;r.nanAnts=nan;
    r.ok=r.state==='running'&&r.mutedState==='suspended'&&r.unmutedState==='running'&&maxV<=AM.MAXV+12&&Math.max(...nodes)<=160&&nodes[nodes.length-1]<=Math.max(...nodes.slice(0,10))+40&&clipN===0;
    return r}));

  // 4. screenshot both views
  await run('shots',async pg=>{const A='window.antsim';await pg.evaluate(()=>{for(let i=0;i<1800*2;i++)window.antsim.tick(1/30)});await new Promise(r=>setTimeout(r,800));
    await pg.screenshot({path:path.join(__dirname,'shot_surface.png')});await pg.evaluate(()=>window.antsim.setView('U'));await new Promise(r=>setTimeout(r,1200));
    await pg.screenshot({path:path.join(__dirname,'shot_under.png')});return{ok:true}});

  console.log(JSON.stringify(out,null,1));await br.close();srv.close();
})();
