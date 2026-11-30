// Worldgen screenshots: each biome on M and on a 256-wide map, zoomed out and zoomed in, at phone size (390x844 @2x).
//   node worldgen_shots.js <folder> [outDir] [--night] [--rain] [--season=Autumn] [--seed=N]
// The 256-wide map is a test-only size (MAPS.XXL is added from the page) until the picker has it.
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..'),out=path.resolve(process.argv[3]&&!process.argv[3].startsWith('--')?process.argv[3]:path.join(__dirname,'worldgen_shots'));
const flag=n=>process.argv.includes('--'+n),opt=n=>{const a=process.argv.find(x=>x.startsWith('--'+n+'='));return a?a.split('=')[1]:null};
const MIME={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(b)})});
(async()=>{
  await new Promise(r=>srv.listen(0,r));fs.mkdirSync(out,{recursive:true});
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const pg=await br.newPage();await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',async m=>{if(m.type()!=='error')return;const a=m.args()[0];errs.push(a?await a.evaluate(e=>e&&e.stack?e.stack.split('\n').slice(0,3).join(' / '):String(e)).catch(()=>m.text()):m.text())});
  await pg.goto(`http://localhost:${srv.address().port}/index.html`);await new Promise(r=>setTimeout(r,1500));
  const seed=+(opt('seed')||11),season=opt('season'),night=flag('night'),rain=flag('rain'),tag=(night?'_night':'')+(rain?'_rain':'')+(season?'_'+season:'');
  await pg.addStyleTag({content:'#coach,#toast,#noteBox,#pinBox{display:none!important}'});
  const files=[];
  for(const map of['M','XXL'])for(const biome of['forest','desert','jungle']){
    const info=await pg.evaluate(async(map,biome,seed,season,night,rain)=>{
      const C=await import('/src/config.js'),cam=await import('/src/render/camera.js'),st=await import('/src/sim/state.js');
      C.MAPS.XL={w:192,name:'XL (test)'};C.MAPS.XXL={w:256,name:'XXL (test)'};
      const A=window.antsim,sim=st.sim;A.setSpeed(0);A.S.map=map;if(season)A.S.season=season;else A.S.season='auto';
      Math.random=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(42);
      A.init('balanced',{species:biome==='jungle'?'leafcutter':biome==='desert'?'fire':'harvester',biome,seed});
      for(let i=0;i<1800*1.2;i++)A.tick(1/30);
      if(night){sim.col.light=.42}   // the render reads col.light; no tick runs before the shot
      if(rain){sim.col.rain=.8;sim.col.wet=.8}
      const big=sim.props.filter(p=>p.k==='log').concat(sim.props.filter(p=>p.k==='stone')).sort((a,b)=>Math.hypot(a.x-sim.ex,a.y-sim.ey)/(a.k==='log'?2:1)-Math.hypot(b.x-sim.ex,b.y-sim.ey)/(b.k==='log'?2:1));
      const f=big[0]||{x:sim.ex,y:sim.ey};
      return{W:sim.W,H:sim.H,focus:[f.x,f.y],props:sim.props.length};
    },map,biome,seed,season,night,rain);
    for(const z of[1,3.5]){
      await pg.evaluate(async(z,fx,fy,rain)=>{const cam=await import('/src/render/camera.js'),st=await import('/src/sim/state.js');const c=cam.cams.S;c.z=z;c.px=z>1?fx:st.sim.W/2;c.py=z>1?fy:st.sim.H/2;cam.clampCam(c);if(rain){st.sim.col.rain=.8;st.sim.col.wet=.8}},z,info.focus[0],info.focus[1],rain);
      await new Promise(r=>setTimeout(r,700));
      const f=path.join(out,`${biome}_${map}_z${z}${tag}.png`);await pg.screenshot({path:f});files.push(f);
    }
    console.error(map,biome,`${info.W}x${info.H}`,info.props,'props');
  }
  console.log(JSON.stringify({files,errors:errs},null,1));
  await br.close();srv.close();
})();
