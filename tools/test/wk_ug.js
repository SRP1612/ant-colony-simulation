// The underground (v1.5) with the sim in its worker: the buried things reach the page, hand-carving down to a fossil
// sends its new state (seen, found), the page draws it, a tap opens the inspector and it stays open, the find is
// logged, and a save made in the worker carries the find through a load. Usage: node wk_ug.js ../..
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..');
const T={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(b)})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});const pg=await br.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await pg.goto(`http://localhost:${srv.address().port}/index.html?worker=1`);await wait(2000);
  await pg.addStyleTag({content:'#coach,#toast,#noteBox,#pinBox{display:none!important}'});
  const res={errors:errs};
  res.worker=await pg.evaluate(async()=>(await import('/src/bridge.js')).mode.worker);
  await pg.evaluate(()=>{const A=window.antsim;A.S.map='M';A.init('balanced',{species:'harvester',biome:'forest',seed:21});A.setSpeed(0)});
  await wait(1500);
  /* the page's mirror: items, none of them found; pick a fossil with diggable soil straight above it */
  const pick=await pg.evaluate(async()=>{const sim=(await import('/src/sim/state.js')).sim,U=await import('/src/world/underground.js');
    const blk=new Set();for(const it of sim.ug)if(!(it.st&4)&&U.UG[it.k].block)U.eachFoot(it,j=>blk.add(j));
    const n={};for(const it of sim.ug)if(!(it.st&4))n[it.k]=(n[it.k]||0)+1;
    for(const it of sim.ug){if(it.k!=='fossil'||it.st)continue;   // a 5-cell hand tunnel ending beside it: from above, the left, the right or below
      for(const [dx,dy,sx,sy] of [[1,-5,0,1],[-5,1,1,0],[7,1,-1,0],[1,7,0,-1]]){const path=[];let ok=true;
        for(let s=0;s<5;s++){const x=it.x+dx+sx*s,y=it.y+dy+sy*s,j=y*sim.W+x;if(blk.has(j)||!(sim.soil[j]>=1&&sim.soil[j]<=4))ok=false;path.push([x,y])}
        if(ok)return{id:it.id,x:it.x,y:it.y,path,n}}}
    return{n}});
  res.onPage=pick.n;
  if(pick.id!=null){
    await pg.evaluate(async p=>{const {cmd}=await import('/src/bridge.js');p.path.forEach(([x,y],s)=>cmd('carve',x,y,s===0))},pick);
    await wait(1200);
    res.state=await pg.evaluate(async p=>{const sim=(await import('/src/sim/state.js')).sim;return{st:sim.ug[p.id].st,fossils:sim.col.fossils,log:(sim.events||[]).map(e=>e.m).filter(m=>/fossil/i.test(m))}},pick);
    /* tap it, zoomed in, in the underground view */
    const pos=await pg.evaluate(async p=>{window.antsim.setView('U');await new Promise(r=>setTimeout(r,700));const cam=await import('/src/render/camera.js');
      const c=cam.cams.U;c.z=5;c.px=p.x+1.5;c.py=p.y+1.5;cam.clampCam(c);cam.setCam('U');const r=document.getElementById('cv').getBoundingClientRect(),d=cam.dpr;
      return{x:r.left+cam.P(p.x+1.5)/d,y:r.top+cam.Q(p.y+2.2)/d}},pick);
    await wait(500);await pg.screenshot({path:path.join(__dirname,'wk_ug.png')});
    await pg.touchscreen.tap(pos.x,pos.y);await wait(500);
    const read=()=>pg.evaluate(()=>{const el=document.getElementById('insp');return el.hidden?'(closed)':document.getElementById('inspTitle').textContent+' | '+[...document.querySelectorAll('#inspBody .r')].map(r=>r.textContent).join(' · ')});
    res.tap=await read();await wait(3000);res.after3s=await read();
    /* save in the worker, load it back: the find survives */
    res.save=await pg.evaluate(async p=>{const A=window.antsim,{restoreSave}=await import('/src/bridge.js'),sim=(await import('/src/sim/state.js')).sim;
      const s=await A.snapshot();const had=!!(s.ug&&s.ug.fd.includes(p.id)),layers=!!(s.a.uV||s.a.origS);restoreSave(s);await new Promise(r=>setTimeout(r,1500));
      return{inSave:had,layersInSave:layers,afterLoad:sim.ug[p.id]&&sim.ug[p.id].st,n:sim.ug.length}},pick);
  }
  res.ok=res.worker===true&&pick.id!=null&&(res.state.st&3)===3&&res.state.fossils===1&&res.state.log.length>0&&/\|/.test(res.tap||'')&&res.after3s===res.tap&&res.save.inSave&&!res.save.layersInSave&&(res.save.afterLoad&3)===3&&!errs.length;
  console.log(JSON.stringify(res,null,1));await br.close();srv.close();process.exit(res.ok?0:1)})();
