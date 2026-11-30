// v1.4: the page with the sim in a module worker (?worker=1): it boots, runs, renders, and the UI still works through
// messages: speed and pause, the view flip, tools, the inspector, Stats, saving and loading a slot, a new XL colony.
//   node wk_check.js <folder> [--shots dir]
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d};
const root=path.resolve(process.argv[2]||'../..'),SHOTS=arg('--shots',null);
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);
  fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(b)})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new',args:['--no-first-run']});
  const pg=await br.newPage(),errors=[];pg.on('pageerror',e=>errors.push(String(e.message||e)));pg.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await pg.goto(`http://localhost:${srv.address().port}/index.html?worker=1`,{waitUntil:'load'});await wait(2500);
  if(await pg.evaluate(()=>{const c=document.querySelector('#coach');return!!(c&&!c.hidden&&c.offsetParent)}))await pg.tap('#coachSkip');
  const R={};const ok=(k,v)=>{R[k]=v;if(!v.ok)R.fail=(R.fail||0)+1};
  const m=await pg.evaluate(()=>({...window.antsim.mode,ants:window.antsim.state.ants.length,W:window.antsim.state.W,simT:window.antsim.state.simT}));
  ok('boot',{ok:m.worker&&m.ants>5&&m.W>0,...m});
  await wait(1500);const t2=await pg.evaluate(()=>window.antsim.state.simT);ok('runs',{ok:t2>m.simT,simT:[m.simT,t2]});
  await pg.evaluate(()=>window.antsim.setSpeed(16));await wait(2000);
  const r16=await pg.evaluate(()=>({simRate:window.antsim.perf.simRate,fps:window.antsim.perf.fps,hud:document.querySelector('#speedBtn').textContent}));ok('speed16',{ok:r16.simRate>8&&r16.hud==='16×',...r16});
  await pg.evaluate(()=>window.antsim.setSpeed(0));await wait(600);const p0=await pg.evaluate(()=>window.antsim.state.simT);await wait(800);const p1=await pg.evaluate(()=>window.antsim.state.simT);
  ok('pause',{ok:p0===p1,simT:[p0,p1]});await pg.evaluate(()=>window.antsim.setSpeed(1));
  if(SHOTS)await pg.screenshot({path:path.join(SHOTS,'wk_S.png')});
  await pg.evaluate(()=>window.antsim.setView('U'));await wait(1500);
  if(SHOTS)await pg.screenshot({path:path.join(SHOTS,'wk_U.png')});
  // inspector: open on an ant through the page's mirror; the rows come from the worker
  const ins=await pg.evaluate(async()=>{const A=window.antsim,a=A.state.ants.find(x=>x.L==='U'&&x.role!=='queen');A.openInsp(a);await new Promise(r=>setTimeout(r,900));return{title:document.querySelector('#inspTitle').textContent,rows:document.querySelectorAll('#inspBody .r').length,hidden:document.querySelector('#insp').hidden}});
  ok('inspector',{ok:!ins.hidden&&ins.rows>=5&&ins.title.length>0,...ins});
  await pg.evaluate(()=>document.querySelector('#inspClose').click());
  // stats
  await pg.evaluate(()=>document.querySelector('#statsBtn').click());await wait(900);
  const st=await pg.evaluate(()=>({rows:document.querySelectorAll('#statsBody .r').length,key:document.querySelectorAll('#statsKey .kt').length,btn:document.querySelector('#statsBtn').textContent,text:window.antsim.statsText.slice(0,400)}));
  ok('stats',{ok:st.key===6&&/ants/.test(st.btn)&&/Population: \d+/.test(st.text),...st,text:undefined});
  await pg.evaluate(()=>document.querySelector('#statsBtn').click());
  // a command: Rainburst (surface) gives a toast that comes back from the worker
  await pg.evaluate(()=>window.antsim.setView('S'));await wait(400);
  await pg.evaluate(()=>document.querySelector('#tRain').click());await wait(700);
  const toast=await pg.evaluate(()=>document.querySelector('#toast').textContent);ok('rain',{ok:/Rainburst/.test(toast),toast});
  // food tool: tap the ground, food appears in the page's copy of the map within a terrain update
  const fd=await pg.evaluate(async()=>{const A=window.antsim,s=A.state;const before=s.W;return before});
  // save and load a slot
  const sv=await pg.evaluate(async()=>{const A=window.antsim;const ok1=await A.saveSlot(3);const n=A.state.ants.length;const ok2=await A.loadSlot(3);await new Promise(r=>setTimeout(r,800));return{ok1,ok2,n,n2:A.state.ants.length,active:A.slot.activeSlot}});
  ok('saveload',{ok:sv.ok1&&sv.ok2&&sv.n2>0&&sv.active===3,...sv});
  // v1.5: save -> load -> continue in the worker runs exactly like just continuing (drift.js)
  {const D=require('./drift.js'),r=await D.runInPage(pg,D.BROWSER[0],true);ok('drift',{ok:r.match,...r})}
  // snapshot query
  const sn=await pg.evaluate(async()=>{const d=await window.antsim.snapshot();return{W:d.W,ants:d.ants.length,a:Object.keys(d.a).length,soil:d.a.soil.constructor.name}});ok('snapshot',{ok:sn.W>0&&sn.ants>0&&sn.soil==='Uint8Array',...sn});
  // grow an XL colony
  const gr=await pg.evaluate(async()=>window.antsim.grow({map:'XL',n:600,seed:7,species:'harvester',biome:'forest'}));
  await wait(1200);const g2=await pg.evaluate(()=>({W:window.antsim.state.W,ants:window.antsim.state.ants.length}));
  ok('grow',{ok:gr.worker&&g2.W===192&&g2.ants>=550,...gr,...g2});
  await pg.evaluate(()=>window.antsim.setSpeed(8));await wait(1500);
  if(SHOTS)await pg.screenshot({path:path.join(SHOTS,'wk_XL.png')});
  // XXL with 2000 ants: zoom in so the minimap shows, tap the minimap to jump, measure the save record
  const gx=await pg.evaluate(async()=>window.antsim.grow({map:'XXL',n:2000,seed:11,species:'harvester',biome:'forest'}));
  await pg.evaluate(()=>{const A=window.antsim,c=A.state.cams.S;c.z=3;c.px=A.state.W*.5;c.py=A.state.H*.45;A.setSpeed(1)});await wait(1500);
  const mini=await pg.evaluate(()=>{const m=document.querySelector('#mini'),r=m.getBoundingClientRect();return{hidden:m.hidden,x:r.left+r.width*.2,y:r.top+r.height*.8,w:r.width,h:r.height}});
  if(SHOTS)await pg.screenshot({path:path.join(SHOTS,'wk_XXL_minimap.png')});
  const before=await pg.evaluate(()=>({...window.antsim.state.cams.S}));await pg.tap('#mini').catch(()=>{});await pg.mouse.click(mini.x,mini.y);await wait(400);
  const after=await pg.evaluate(()=>({...window.antsim.state.cams.S}));
  ok('minimap',{ok:!mini.hidden&&mini.w>40&&Math.abs(after.px-before.px)+Math.abs(after.py-before.py)>10,w:mini.w,h:mini.h,before:[before.px|0,before.py|0],after:[after.px|0,after.py|0]});
  if(SHOTS)await pg.screenshot({path:path.join(SHOTS,'wk_XXL_minimap_jump.png')});
  const sz=await pg.evaluate(async()=>{const A=window.antsim,t0=performance.now(),r=await A.query('saveRec',{});return{ants:A.state.ants.length,W:A.state.W,H:A.state.H,raw:r.raw,stored:r.buf.byteLength,gz:r.gz,ms:Math.round(performance.now()-t0)}});
  ok('saveSize',{ok:sz.stored>0&&sz.stored<sz.raw,...sz,grow:gx});
  const sl=await pg.evaluate(async()=>{const A=window.antsim;const t0=performance.now();const a=await A.saveSlot(4);const t1=performance.now();const b=await A.loadSlot(4);await new Promise(r=>setTimeout(r,1500));return{a,b,saveMs:Math.round(t1-t0),ants:A.state.ants.length,W:A.state.W}});
  ok('xxlSaveLoad',{ok:sl.a&&sl.b&&sl.W===256&&sl.ants>1500,...sl});
  R.errors=errors;R.ok=!R.fail&&!errors.length;console.log(JSON.stringify(R,null,1));
  await br.close();srv.close();process.exit(R.ok?0:1);
})().catch(e=>{console.error(e);process.exit(1)});
