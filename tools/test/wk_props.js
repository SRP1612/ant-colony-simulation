// Props with the sim in its worker: they reach the page, a tap on one opens the inspector, and it stays open across
// the worker's 2-second resend of the prop list. Usage: node wk_props.js ../..
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..');
const T={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(b)})});
(async()=>{await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});const pg=await br.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await pg.goto(`http://localhost:${srv.address().port}/index.html?worker=1`);await new Promise(r=>setTimeout(r,2000));
  await pg.addStyleTag({content:'#coach,#toast,#noteBox,#pinBox{display:none!important}'});
  const res={errors:errs};
  res.worker=await pg.evaluate(async()=>(await import('/src/bridge.js')).mode.worker);
  await pg.evaluate(()=>{const A=window.antsim;A.S.map='L';A.init('balanced',{species:'leafcutter',biome:'jungle',seed:5});A.setSpeed(0)});
  await new Promise(r=>setTimeout(r,1500));
  const pos=await pg.evaluate(async()=>{const cam=await import('/src/render/camera.js'),sim=(await import('/src/sim/state.js')).sim;
    const p=(sim.props||[]).filter(q=>q.k==='log')[0];if(!p)return{n:(sim.props||[]).length};
    const c=cam.cams.S;c.z=4;c.px=p.x;c.py=p.y;cam.clampCam(c);cam.setCam('S');const r=document.getElementById('cv').getBoundingClientRect(),d=cam.dpr;
    return{n:sim.props.length,x:r.left+cam.P(p.x)/d,y:r.top+cam.Q(p.y)/d}});
  res.propsOnPage=pos.n;
  if(pos.x!=null){await new Promise(r=>setTimeout(r,300));await pg.touchscreen.tap(pos.x,pos.y);await new Promise(r=>setTimeout(r,500));
    const read=()=>pg.evaluate(()=>{const el=document.getElementById('insp');return el.hidden?'(closed)':document.getElementById('inspTitle').textContent+' | '+[...document.querySelectorAll('#inspBody .r')].map(r=>r.textContent).join(' · ')});
    res.tap=await read();await new Promise(r=>setTimeout(r,3000));res.after3s=await read()}
  res.ok=res.worker===true&&res.propsOnPage>0&&/\|/.test(res.tap||'')&&res.after3s===res.tap&&!errs.length;
  console.log(JSON.stringify(res,null,1));await br.close();srv.close();process.exit(res.ok?0:1)})();
