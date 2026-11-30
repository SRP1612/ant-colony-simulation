// Times rendering in headless Chrome at phone size (390x844 @2x), for handoff/perf_baseline.md. Not part of run.js.
//   node perf_render.js <folder> [--json out.json]
// For each map (L, and a 256-wide XL that only this test adds) and ant count (300/1000/3000):
//  - render(): 40 direct calls per view and camera (fit, and zoomed 4x on the entrance), each followed by a 1-pixel
//    getImageData so the GPU work is included, not just the JS that records the draw calls;
//  - a 4 s CPU profile of the real frame loop at 1x, self time grouped by file (render/, sim/, ui/) and by function;
//  - the page's own fps and the frame interval (rAF).
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d};
const root=path.resolve(process.argv[2]||'../..'),OUT=arg('--json',null),THROTTLE=+arg('--throttle',1),QUICK=process.argv.includes('--loop-only');
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);
  fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(b)})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const CASES=[];for(const map of ['L','XL'])for(const n of [300,1000,3000])CASES.push({map,n});

function group(profile){
  const byId=new Map(profile.nodes.map(n=>[n.id,n])),hits=new Map();for(const id of profile.samples)hits.set(id,(hits.get(id)||0)+1);
  const ms=(profile.endTime-profile.startTime)/1000,dt=ms/profile.samples.length,byFile={},byFn={};
  for(const [id,h] of hits){const cf=byId.get(id).callFrame,u=cf.url||'';const file=u.includes('/src/')?u.split('/src/')[1]:u?path.basename(u):'';
    const dir=file?file.split('/')[0].replace('.js',''):(cf.functionName||'native');
    const g=/^(render|sim|world|ui|util)$/.test(dir)?dir:file?'other js':cf.functionName==='(idle)'?'idle':cf.functionName==='(program)'?'program (browser, incl. canvas)':cf.functionName==='(garbage collector)'?'GC':'native: '+cf.functionName;
    byFile[g]=(byFile[g]||0)+h*dt;const fk=(cf.functionName||'(anon)')+(file?' ['+file+']':'');byFn[fk]=(byFn[fk]||0)+h*dt}
  const pct=o=>Object.fromEntries(Object.entries(o).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[k,+(v/ms*100).toFixed(1)]));
  return{ms:+ms.toFixed(0),byGroupPct:pct(byFile),topFunctionsPct:Object.fromEntries(Object.entries(pct(byFn)).filter(([k])=>!/^\((idle|program)\)$/.test(k)).slice(0,12))};
}

(async()=>{
  await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const pg=await br.newPage();const errors=[];pg.on('pageerror',e=>errors.push(String(e.message||e)));
  await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await pg.goto(`http://localhost:${srv.address().port}/index.html`,{waitUntil:'load'});await wait(2000);
  if(await pg.evaluate(()=>{const c=document.querySelector('#coach');return!!(c&&!c.hidden&&c.offsetParent)}))await pg.tap('#coachSkip');
  await pg.evaluate(async()=>{
    const m=f=>import('/src/'+f);
    const [cfg,ants,ter,st,view,rr,cam,dom]=await Promise.all(['config.js','sim/ants.js','world/terrain.js','sim/state.js','view.js','render/render.js','render/camera.js','ui/dom.js'].map(m));
    cfg.MAPS.XL={w:256,name:'XL (test only)'};window.__P={cfg,ants,ter,st,view,rr,cam,dom};
  });
  const cdp=await pg.target().createCDPSession();if(THROTTLE>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:THROTTLE});await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:250});
  const results=[];
  for(const c of CASES){
    const setup=await pg.evaluate(c=>{
      const {cfg,ants,ter,st,view}=window.__P,A=window.antsim,sim=st.sim;
      view.page.paused=false;A.setSpeed(1);Object.assign(A.S,{map:c.map,foodRate:60,predators:true,season:'auto'});
      A.init('balanced',{seed:20261130,species:'harvester',biome:'forest'});A.S.speed=1;view.page.paused=true;
      const top=()=>{const pool=sim.ants.filter(a=>a.role!=='queen'&&a.role!=='alate');let k=0;
        while(sim.ants.length<c.n){const p=pool[k++%pool.length],ci=ter.pickCell(1+(k%(sim.CH.length-1)));
          const a=ants.mkAnt(p.role,p.caste,ci%sim.W,(ci/sim.W)|0,Math.random()*200);a.energy=1;a.life=1e6;
          if((a.role==='forager'||a.role==='scout')&&Math.random()<.5){a.L='S';a.x=sim.ex+.5+(Math.random()-.5);a.y=sim.ey+.5+(Math.random()-.5);a.ang=Math.random()*6.283;a.hs=1;a.fs=0;a.timer=0;a.st='out';a.dumpR=2.5+Math.random()*4}}};
      for(let i=0;i<300;i++)A.tick(1/30);top();for(let i=0;i<900;i++){A.tick(1/30);if(i%150===0){top();sim.col.food=Math.max(sim.col.food,400)}}top();
      return{W:sim.W,H:sim.H,ants:sim.ants.length,surface:sim.ants.filter(a=>a.L==='S').length};
    },c);
    const r={map:c.map,...setup,target:c.n,render:{},frames:{}};
    for(const v of ['S','U']){
      if(!QUICK)for(const camName of ['fit','zoom4']){
        r.render[v+'_'+camName]=await pg.evaluate((v,camName)=>{
          const {st,view,rr,cam,dom}=window.__P,sim=st.sim;view.page.view=v;view.page.flip=null;view.page.camAnim=null;cam.resetCam(v);
          if(camName==='zoom4'){const cm=cam.cams[v];cm.z=4;cm.px=sim.ex+.5;cm.py=v==='S'?sim.ey+.5:12;cam.clampCam(cm)}
          cam.layout();const g=dom.cv.getContext('2d');rr.render(performance.now());g.getImageData(0,0,1,1);
          const rec=[],full=[];for(let i=0;i<40;i++){let t=performance.now();rr.render(t);const t1=performance.now();g.getImageData(0,0,1,1);const t2=performance.now();rec.push(t1-t);full.push(t2-t)}
          const med=a=>{a.sort((x,y)=>x-y);return+a[a.length>>1].toFixed(2)};return{recordMs:med(rec),withGpuMs:med(full),canvas:dom.cv.width+'x'+dom.cv.height};
        },v,camName);
      }
      // the real frame loop for 4 s at 1x: CPU profile, fps, frame interval
      await pg.evaluate(v=>{const {view,cam}=window.__P;view.page.view=v;cam.resetCam(v);cam.layout();view.page.paused=false;window.antsim.setSpeed(1)},v);await wait(500);
      await pg.evaluate(()=>{window.__fr=[];let last=performance.now();const f=t=>{window.__fr.push(t-last);last=t;if(window.__fr.length<100000)window.__raf=requestAnimationFrame(f)};window.__raf=requestAnimationFrame(f)});
      await cdp.send('Profiler.start');await wait(4000);const {profile}=await cdp.send('Profiler.stop');
      const fr=await pg.evaluate(()=>{cancelAnimationFrame(window.__raf);const a=window.__fr.slice(5).sort((x,y)=>x-y);window.antsim.setSpeed(0);return{frames:a.length,p50:+a[a.length>>1].toFixed(2),p95:+a[Math.floor(a.length*.95)].toFixed(2),fps:window.antsim.perf.fps}});
      r.frames[v]={...fr,profile:group(profile)};
    }
    // the fastest speed: how much simulated time per real second the page manages (the frame loop gives ticks 11 ms per frame)
    await pg.evaluate(()=>{const {view,cam}=window.__P;view.page.view='S';cam.resetCam('S');cam.layout();view.page.paused=false;window.antsim.setSpeed(16)});await wait(5000);
    r.speed16=await pg.evaluate(()=>{const p=window.antsim.perf;window.antsim.setSpeed(0);return{simRate:+p.simRate.toFixed(1),fps:p.fps}});
    results.push(r);console.error(`   16x: sim rate ${r.speed16.simRate}x at ${r.speed16.fps} fps`);
    console.error(`${c.map} ${r.W}x${r.H} ants ${r.ants} (${r.surface} surface)`);
    for(const [k,x] of Object.entries(r.render))console.error(`   render ${k.padEnd(8)} record ${x.recordMs} ms, with GPU ${x.withGpuMs} ms (${x.canvas})`);
    for(const [k,x] of Object.entries(r.frames))console.error(`   loop ${k}: ${x.fps} fps, frame p50 ${x.p50} p95 ${x.p95} ms; ${JSON.stringify(x.profile.byGroupPct)}`);
  }
  const out=JSON.stringify({chrome:await br.version(),cpuThrottle:THROTTLE,errors,results},null,1);if(OUT)fs.writeFileSync(OUT,out);else console.log(out);
  await br.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
