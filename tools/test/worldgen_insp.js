// Worldgen page checks at phone size: tapping a log, a stone and a toadstool opens the inspector with a description,
// a tap on an ant still opens the ant, and the placeholder shapes draw (no pack art) without errors.
//   node worldgen_insp.js <folder>      writes worldgen_shots/placeholders.png
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..'),out=path.join(__dirname,'worldgen_shots');
const MIME={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(b)})});
(async()=>{
  await new Promise(r=>srv.listen(0,r));fs.mkdirSync(out,{recursive:true});
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const pg=await br.newPage();await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',async m=>{if(m.type()!=='error')return;const a=m.args()[0];errs.push(a?await a.evaluate(e=>e&&e.stack?e.stack.split('\n').slice(0,3).join(' / '):String(e)).catch(()=>m.text()):m.text())});
  await pg.goto(`http://localhost:${srv.address().port}/index.html`);await new Promise(r=>setTimeout(r,1500));
  await pg.addStyleTag({content:'#coach,#toast,#noteBox,#pinBox{display:none!important}'});
  const res={taps:{},errors:errs};
  // a jungle map has logs, stones and toadstools; tap each at its screen position, zoomed in
  for(const k of['log','stone','mushrooms']){
    const pos=await pg.evaluate(async k=>{
      const cam=await import('/src/render/camera.js'),st=await import('/src/sim/state.js'),A=window.antsim,sim=st.sim;
      if(k==='log'){A.setSpeed(0);A.S.map='L';A.init('balanced',{species:'leafcutter',biome:'jungle',seed:5})}
      A.setSpeed(0);const gap=q=>Math.min(9,...sim.ants.filter(a=>a.L==='S').map(a=>Math.hypot(a.x-q.x,a.y-q.y)),...sim.rivals.map(a=>Math.hypot(a.x-q.x,a.y-q.y)));const p=sim.props.filter(q=>q.k===k).sort((a,b)=>gap(b)-gap(a))[0];if(!p)return null;   // the one furthest from any ant, so the tap is the prop's
      const c=cam.cams.S;c.z=4;c.px=p.x;c.py=p.y;cam.clampCam(c);cam.setCam('S');
      const r=document.getElementById('cv').getBoundingClientRect(),d=cam.dpr;return{x:r.left+cam.P(p.x)/d,y:r.top+cam.Q(p.y)/d};
    },k);
    if(!pos){res.taps[k]='none on the map';continue}
    await new Promise(r=>setTimeout(r,300));await pg.touchscreen.tap(pos.x,pos.y);await new Promise(r=>setTimeout(r,400));
    res.taps[k]=await pg.evaluate(()=>{const el=document.getElementById('insp');return el.hidden?'(inspector closed)':document.getElementById('inspTitle').textContent+' | '+[...document.querySelectorAll('#inspBody .r')].map(r=>r.textContent).join(' · ')});
    await pg.evaluate(()=>document.getElementById('inspClose').click());
  }
  // a tap on a surface ant still opens the ant
  res.taps.ant=await pg.evaluate(async()=>{
    const cam=await import('/src/render/camera.js'),st=await import('/src/sim/state.js'),sim=st.sim;let a=null;for(let i=0;i<5400&&!a;i++){window.antsim.tick(1/30);if(i>300&&i%30===0)a=sim.ants.find(a=>a.L==='S'&&a.role!=='alate')}   // until one is out foragingif(!a)return null;
    const c=cam.cams.S;c.z=4;c.px=a.x;c.py=a.y;cam.clampCam(c);cam.setCam('S');const r=document.getElementById('cv').getBoundingClientRect(),d=cam.dpr;return{x:r.left+cam.P(a.x)/d,y:r.top+cam.Q(a.y)/d};
  }).then(async p=>{if(!p)return 'no surface ant';await pg.touchscreen.tap(p.x,p.y);await new Promise(r=>setTimeout(r,400));return pg.evaluate(()=>document.getElementById('insp').hidden?'(closed)':document.getElementById('inspTitle').textContent)});
  // placeholders: drop the pack's prop sprites and draw a forest zoomed in
  await pg.evaluate(async()=>{
    const sp=await import('/src/render/sprites.js'),cam=await import('/src/render/camera.js'),st=await import('/src/sim/state.js'),A=window.antsim,sim=st.sim;
    document.getElementById('inspClose').click();A.S.map='M';A.init('balanced',{species:'harvester',biome:'forest',seed:4});
    const spr={...sp.SpriteManager.spr};for(const k of['log','stone','pebbles','twig','leaf_litter','mushrooms','grass_tuft'])delete spr[k];sp.SpriteManager.spr=spr;
    const d=q=>Math.hypot(q.x-sim.W/2,q.y-sim.H*.4),p=sim.props.filter(q=>q.k==='log'||q.k==='stone').sort((a,b)=>d(a)-d(b))[0]||sim.props[0],c=cam.cams.S;c.z=3.5;c.px=p.x;c.py=p.y;cam.clampCam(c);window.__ph={n:sim.props.length,p:[p.x,p.y],cam:[c.px,c.py,c.z]};
  });
  await new Promise(r=>setTimeout(r,700));res.ph=await pg.evaluate(async()=>{const cam=await import('/src/render/camera.js');return{...window.__ph,now:[cam.cams.S.px,cam.cams.S.py,cam.cams.S.z]}});await pg.screenshot({path:path.join(out,'placeholders.png')});
  res.ok=!errs.length&&!/closed|no surface/.test(res.taps.ant)&&['log','stone','mushrooms'].every(k=>/^(Fallen log|Flat stone|Toadstools) \|/.test(res.taps[k]||''));
  console.log(JSON.stringify(res,null,1));
  await br.close();srv.close();process.exit(res.ok?0:1);
})();
