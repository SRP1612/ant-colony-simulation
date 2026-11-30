// v1.4 phase 2 perf: big maps and big colonies in the real page at phone size (390x844 @2x), for handoff/perf_baseline.md.
//   node perf_scale.js <folder> [--throttle 4] [--json out.json] [--cases XL:1000,XXL:3000] [--worker 0|1]
// For each case (XL 192 wide and XXL 256 wide, 1000 and 3000 ants): grow a seeded colony to the target by adding
// workers that copy the existing role mix (about half the new foragers start on the surface), settle it, then per view:
//  - 1x for 3 s: page fps and frame interval (rAF);
//  - 16x for 5 s: the sim rate reached (sim seconds per real second) and the page fps at the same time.
// Works on the v1.4 phase 1 page too (no antsim.grow there: it grows the colony through the page's own sim modules),
// so the same script gives the before and after numbers.
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d};
const root=path.resolve(process.argv[2]||'../..'),OUT=arg('--json',null),THROTTLE=+arg('--throttle',1),WORKER=arg('--worker',null);
const CASES=(arg('--cases','XL:1000,XL:3000,XXL:1000,XXL:3000')).split(',').map(s=>{const [map,n]=s.split(':');return{map,n:+n}});
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);
  fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(b)})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));

/* one case on a page that is already loaded; also used by run.js */
/* CPU throttling set on the page does not reach its workers: throttle each worker target too (where Chrome allows it) */
async function throttleWorkers(pg,rate){let n=0;const err=[];
  for(const t of pg.browser().targets()){if(!/worker/.test(t.type()))continue;try{const s=await t.createCDPSession();await s.send('Emulation.setCPUThrottlingRate',{rate});n++}catch(e){err.push(t.type()+': '+e.message)}}
  return n+(err.length?' ('+err.join('; ')+')':'')}
async function runCase(pg,c,log=()=>{},rate=1){
  if(rate>1)log(`   workers throttled: ${await throttleWorkers(pg,rate)}`);
  const setup=await pg.evaluate(async c=>{
    const A=window.antsim;
    if(A.grow){A.setSpeed(0);return await A.grow({map:c.map,n:c.n,seed:20261130,species:'harvester',biome:'forest'})}
    // phase 1 page: no worker, grow through the page's own modules (as perf_render.js did)
    const m=f=>import('/src/'+f);const [cfg,ants,ter,st,view]=await Promise.all(['config.js','sim/ants.js','world/terrain.js','sim/state.js','view.js'].map(m));
    if(!cfg.MAPS.XL||cfg.MAPS.XL.w!==192)cfg.MAPS.XL={w:192,name:'XL (test only)'};if(!cfg.MAPS.XXL)cfg.MAPS.XXL={w:256,name:'XXL (test only)'};
    const sim=st.sim;A.setSpeed(0);Object.assign(A.S,{map:c.map,foodRate:60,predators:true,season:'auto'});
    A.init('balanced',{seed:20261130,species:'harvester',biome:'forest'});
    const top=()=>{const pool=sim.ants.filter(a=>a.role!=='queen'&&a.role!=='alate');let k=0;
      while(sim.ants.length<c.n){const p=pool[k++%pool.length],ci=ter.pickCell(1+(k%(sim.CH.length-1)));
        const a=ants.mkAnt(p.role,p.caste,ci%sim.W,(ci/sim.W)|0,Math.random()*200);a.energy=1;a.life=1e6;
        if((a.role==='forager'||a.role==='scout')&&Math.random()<.5){a.L='S';a.x=sim.ex+.5+(Math.random()-.5);a.y=sim.ey+.5+(Math.random()-.5);a.ang=Math.random()*6.283;a.hs=1;a.fs=0;a.timer=0;a.st='out';a.dumpR=2.5+Math.random()*4}}};
    for(let i=0;i<300;i++)A.tick(1/30);top();for(let i=0;i<900;i++){A.tick(1/30);if(i%150===0){top();sim.col.food=Math.max(sim.col.food,400)}}top();
    return{W:sim.W,H:sim.H,ants:sim.ants.length,surface:sim.ants.filter(a=>a.L==='S').length,worker:false};
  },c);
  const r={map:c.map,target:c.n,...setup,views:{}};
  for(const v of ['S','U']){
    await pg.evaluate(v=>{const A=window.antsim;A.setView(v);A.setSpeed(1)},v);await wait(1200);
    const f1=await pg.evaluate(async()=>{const fr=[];let last=performance.now();await new Promise(res=>{const t0=last;const f=t=>{fr.push(t-last);last=t;if(t-t0<3000)requestAnimationFrame(f);else res()};requestAnimationFrame(f)});
      fr.sort((a,b)=>a-b);return{fps:+(1000/(fr.reduce((s,x)=>s+x,0)/fr.length)).toFixed(0),p50:+fr[fr.length>>1].toFixed(1),p95:+fr[Math.floor(fr.length*.95)].toFixed(1)}});
    await pg.evaluate(()=>{const A=window.antsim;A.setSpeed(16);window.__t0=performance.now();window.__s0=A.state.simT});await wait(1500);
    await pg.evaluate(()=>{window.__t0=performance.now();window.__s0=window.antsim.state.simT;window.__fr=0;const f=()=>{window.__fr++;window.__raf=requestAnimationFrame(f)};window.__raf=requestAnimationFrame(f)});await wait(5000);
    const f16=await pg.evaluate(()=>{cancelAnimationFrame(window.__raf);const A=window.antsim,dt=(performance.now()-window.__t0)/1000,r={simRate:+((A.state.simT-window.__s0)/dt).toFixed(1),fps:+(window.__fr/dt).toFixed(0)};A.setSpeed(0);return r});
    r.views[v]={x1:f1,x16:f16};
    log(`   ${c.map} ${c.n} ${v}: 1x ${f1.fps} fps (p50 ${f1.p50} ms, p95 ${f1.p95}); 16x: sim rate ${f16.simRate}x at ${f16.fps} fps`);
  }
  r.antsEnd=await pg.evaluate(()=>window.antsim.state.ants.length);
  return r;
}
module.exports={runCase,CASES,throttleWorkers};

if(require.main===module)(async()=>{
  await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new',args:['--no-first-run']});
  const results=[];const errors=[];
  for(const c of CASES){
    const pg=await br.newPage();pg.on('pageerror',e=>errors.push(String(e.message||e)));
    await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await pg.goto(`http://localhost:${srv.address().port}/index.html${WORKER!=null?'?worker='+WORKER:''}`,{waitUntil:'load'});await wait(2000);
    if(await pg.evaluate(()=>{const c=document.querySelector('#coach');return!!(c&&!c.hidden&&c.offsetParent)}))await pg.tap('#coachSkip');
    const cdp=await pg.target().createCDPSession();if(THROTTLE>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:THROTTLE});
    const r=await runCase(pg,c,s=>console.error(s),THROTTLE);results.push(r);
    console.error(`${c.map} ${r.W}x${r.H} ants ${r.ants} (${r.surface} on surface)${r.worker?' [worker]':''}`);
    await pg.close();
  }
  const out=JSON.stringify({chrome:await br.version(),cpuThrottle:THROTTLE,errors,results},null,1);if(OUT)fs.writeFileSync(OUT,out);else console.log(out);
  await br.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
