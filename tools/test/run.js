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
  const run=async(name,fn,qs='',throttle=1)=>{console.error('start',name,new Date().toLocaleTimeString());let pg;try{pg=await br.newPage()}catch(e){console.error('newPage retry:',e.message);await new Promise(r=>setTimeout(r,1000));pg=await br.newPage()}pg.on('error',e=>console.error('PAGE CRASH',name,e.message));await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const errs=[];pg.on('pageerror',e=>errs.push('pageerror: '+e.message));pg.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
    if(throttle>1){const cdp=await pg.target().createCDPSession();await cdp.send('Emulation.setCPUThrottlingRate',{rate:throttle})}
    await pg.goto(`http://localhost:${port}/index.html${qs}`,{waitUntil:'load'});await new Promise(r=>setTimeout(r,1500));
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

  // 1b. v1.3 predators: a spider and pits from the start, then 18 sim-minutes on Balanced in each biome
  for(const bi of ['forest','desert','jungle'])await run(`pred_${bi}`,pg=>pg.evaluate(async(bi,mins)=>{
    const A=window.antsim;A.setSpeed(0);A.S.map='M';A.S.predators=true;A.init('balanced',{species:'harvester',biome:bi});
    const DT=1/30,P=A.pred;for(let k=0;k<3;k++)A.placePit(true);A.spawnSpider();
    let nan=0,maxSp=0,maxPits=0;const t0=performance.now(),samples=[];
    for(let m=0;m<mins;m++){for(let i=0;i<1800;i++){A.tick(DT);if(P.spiders.length>maxSp)maxSp=P.spiders.length}const s=A.state;maxPits=Math.max(maxPits,A.pred.pits.length);
      for(const a of s.ants)if(!Number.isFinite(a.x)||!Number.isFinite(a.y))nan++;for(const o of A.pred.spiders)if(!Number.isFinite(o.x)||!Number.isFinite(o.hp))nan++;
      if(m%3===2)samples.push({min:m+1,ants:s.ants.length,food:Math.round(s.col.food),spiders:A.pred.spiders.length,pits:A.pred.pits.length,taken:s.col.spiderKills,pitCaught:s.col.pitCatches});
      await new Promise(r=>setTimeout(r,0))}
    const c=A.state.col;return{msPerSimMin:Math.round((performance.now()-t0)/mins),nanAnts:nan,survived:A.state.ants.length>20&&!!c.queen,ants:A.state.ants.length,deaths:c.deaths,
      spidersSeen:c.spidersSeen,spidersKilled:c.spiders,spidersDriven:c.spidersDriven,antsTakenBySpiders:c.spiderKills,webSnags:c.webbed,pitCatches:c.pitCatches,pitEscapes:c.pitEscapes,pitsFilled:c.pitsFilled,maxSpiders:maxSp,maxPits,
      predatorDeathShare:+((c.spiderKills+c.pitCatches)/Math.max(1,c.deaths)).toFixed(3),samples}},bi,18));

  // 1c. v1.3: the Predators switch removes every spider, pit and web, and frees snagged ants
  await run('pred_toggle',pg=>pg.evaluate(async()=>{const A=window.antsim;A.setSpeed(0);A.S.predators=true;A.init('balanced',{species:'harvester',biome:'desert'});
    for(let i=0;i<1800;i++)A.tick(1/30);const spd=A.spawnSpider();A.placePit();A.spinWeb(10,10);const before={sp:A.pred.spiders.length,pits:A.pred.pits.length,webs:A.pred.webs.length};
    const ins=k=>{A.openInsp(k);return document.getElementById('inspTitle').textContent+' | '+document.getElementById('inspBody').textContent};const insp=[ins(spd),ins(A.pred.pits[0])];
    await new Promise(r=>setTimeout(r,700));const stats=A.statsText.split(/\n/).filter(l=>/^(Spiders|Antlion pits)/.test(l));
    document.getElementById('predBtn').click();for(let i=0;i<60;i++)A.tick(1/30);
    const after={sp:A.pred.spiders.length,pits:A.pred.pits.length,webs:A.pred.webs.length,held:A.state.ants.filter(a=>a.heldK).length,S:A.S.predators};
    for(let i=0;i<1800;i++)A.tick(1/30);const stillOff=A.pred.spiders.length+A.pred.pits.length+A.pred.webs.length;
    document.getElementById('predBtn').click();const backOn={S:A.S.predators,pits:A.pred.pits.length};
    return{before,after,stillOff,backOn,insp,stats,ok:after.sp+after.pits+after.webs===0&&after.held===0&&stillOff===0&&backOn.S===true}}));

  // 1d. v1.3 sprites: species soldiers/queens with fallback, the optional idle pose, the per-biome crater tint
  await run('content_sprites',pg=>pg.evaluate(async()=>{const A=window.antsim,SM=window.SpriteManager;A.setSpeed(0);
    const p=await (await fetch('assets.json')).json(),sp=p.sprites;
    // fallback: a pack without the species castes must use soldier/queen
    const bare=JSON.parse(JSON.stringify(p));delete bare.sprites.fire_soldier;delete bare.sprites.fire_queen;SM.loadPack(bare);
    const fallback={fire:(SM.species='fire',SM.casteKey('soldier')),q:SM.casteKey('queen')};
    if(!sp.fire_soldier)sp.fire_soldier=JSON.parse(JSON.stringify(sp.soldier));if(!sp.worker.idle){sp.worker.idle=[sp.worker.e[1]];sp.worker.idle_se=[sp.worker.se[1]]}
    const errs=SM.loadPack(p);A.init('balanced',{species:'fire',biome:'desert'});
    const withArt={sold:SM.casteKey('soldier'),queen:SM.casteKey('queen'),idle:!!(SM.spr.worker.idle&&SM.spr.worker.idle_rim&&SM.spr.worker.idle_shadow)};
    let drew=0;const c=document.createElement('canvas').getContext('2d');for(const a of A.state.ants.slice(0,40)){SM.ant(c,a,10,10,12);drew++}
    const cr1=SM.crater('entrance'),px1=SM.spr[cr1]&&SM.spr[cr1].frames[0].getContext('2d').getImageData(0,0,SM.spr[cr1].w,SM.spr[cr1].h).data.join(',');
    A.init('balanced',{species:'harvester',biome:'jungle'});const cr2=SM.crater('entrance'),px2=SM.spr[cr2]&&SM.spr[cr2].frames[0].getContext('2d').getImageData(0,0,SM.spr[cr2].w,SM.spr[cr2].h).data.join(',');
    return{fallback,withArt,drew,packErrs:errs.filter(e=>!/brief asks/.test(e)).slice(0,3),crater:cr1,craterDiffersByBiome:!!px1&&px1!==px2,
      ok:fallback.fire==='soldier'&&fallback.q==='queen'&&withArt.sold==='fire_soldier'&&withArt.queen===(sp.fire_queen?'fire_queen':'queen')&&withArt.idle&&cr1==='_crater_entrance'&&px1!==px2}}));

  // 2. real-time perf on Large map at 16x, both views
  await run('perf_L_16x',pg=>pg.evaluate(async()=>{const A=window.antsim;A.S.autoSlow=false;A.S.map='L';A.init('lush',{species:'fire',biome:'jungle'});
    for(let i=0;i<1800*6;i++)A.tick(1/30); // grow the colony first
    A.spawnSpider();for(let k=0;k<4;k++)A.placePit();A.spinWeb(20,20);   // v1.3: predators on screen too
    A.setSpeed(16);const r={};for(const v of['S','U']){A.setView(v);await new Promise(r=>setTimeout(r,1500));const f=[];for(let k=0;k<6;k++){await new Promise(r=>setTimeout(r,1000));f.push({...A.perf})}r[v]=f}
    r.ants=A.state.ants.length;return r}));

  // 3. save/load round trip
  await run('saveload',pg=>pg.evaluate(async()=>{const A=window.antsim;A.setSpeed(0);A.S.predators=true;for(let i=0;i<1800*3;i++)A.tick(1/30);
    A.spawnSpider();A.placePit();A.placePit();A.spinWeb(A.state.W*.2,A.state.H*.3);for(let i=0;i<30;i++)A.tick(1/30);
    const pr=()=>({sp:A.pred.spiders.map(o=>[o.x.toFixed(2),o.y.toFixed(2),o.st,Math.round(o.hp)].join()),pits:A.pred.pits.map(p=>[p.x,p.y,p.caught].join()),webs:A.pred.webs.length,taken:A.state.col.spiderKills,rng:A.snapshot().rng.join('.'),seed:A.state.col.seed});   // v1.4: the RNG carries on where it was saved
    const before=JSON.stringify({n:A.state.ants.length,f:Math.round(A.state.col.food),t:Math.round(A.state.simT),ch:A.state.CH.length,b:A.state.brood.length,...pr()});
    await A.saveSlot(1);A.init('drought',{species:'fire',biome:'desert'});await A.loadSlot(1);
    const after=JSON.stringify({n:A.state.ants.length,f:Math.round(A.state.col.food),t:Math.round(A.state.simT),ch:A.state.CH.length,b:A.state.brood.length,...pr()});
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

  // 3e. v1.4 golden run: fixed seeds must give byte-identical snapshots (see golden.js; the hashes are in golden.json)
  const G=require('./golden.js');
  for(const c of quick?G.CASES.slice(0,3):G.CASES)await run('golden_'+c.name,async pg=>{const r=await G.runInPage(pg,c);return{...r,...G.compare(c.name,r.hash)}});

  // 3f. v1.5 save/load drift: save -> load -> continue runs exactly like just continuing, with the sim on the page and in its worker (drift.js)
  const D=require('./drift.js');
  for(const c of quick?D.BROWSER.slice(0,1):D.BROWSER)for(const wk of [0,1])
    await run(`${c.name}_${wk?'worker':'local'}`,async pg=>{const r=await D.runInPage(pg,c,wk);return{...r,ok:r.match}},`?worker=${wk}`);

  // 4. screenshot both views
  await run('shots',async pg=>{const A='window.antsim';await pg.evaluate(()=>{for(let i=0;i<1800*2;i++)window.antsim.tick(1/30)});await new Promise(r=>setTimeout(r,800));
    await pg.screenshot({path:path.join(__dirname,'shot_surface.png')});await pg.evaluate(()=>window.antsim.setView('U'));await new Promise(r=>setTimeout(r,1200));
    await pg.screenshot({path:path.join(__dirname,'shot_under.png')});return{ok:true}});

  // 5. v1.4 scale: big maps and big colonies with the sim in its worker (?worker=1), at 1x and 16x on both views,
  //    unthrottled and at 4x CPU throttle (a mid-range phone); see perf_scale.js and handoff/perf_baseline.md
  const PS=require('./perf_scale.js');
  for(const thr of quick?[1]:[1,4])for(const c of quick?PS.CASES.slice(-1):PS.CASES)
    await run(`scale_${c.map}_${c.n}${thr>1?'_x'+thr:''}`,async pg=>{
      if(await pg.evaluate(()=>{const c=document.querySelector('#coach');return!!(c&&!c.hidden&&c.offsetParent)}))await pg.tap('#coachSkip');
      const r=await PS.runCase(pg,c);const v=r.views;
      return{worker:r.worker,ants:r.ants,W:r.W,H:r.H,fps1x:{S:v.S.x1.fps,U:v.U.x1.fps},simRate16x:{S:v.S.x16.simRate,U:v.U.x16.simRate},fps16x:{S:v.S.x16.fps,U:v.U.x16.fps},ok:r.worker&&r.ants>=c.n*.95};
    },'?worker=1',thr);

  console.log(JSON.stringify(out,null,1));await br.close();srv.close();
})();
