// v1.7 UI stream checks, at phone size over http (ES modules): shared world links, the Daily terrarium, the species-smart
// food tool, the Nudge/Trail/Rally cycle, the rival nest and chamber inspectors, split view, the Postcard snapshot and
// the Sandbox lab. Usage: node share_ui_check.js ../.. [outDir]   (screenshots go to outDir, default: the temp folder)
const http=require('http'),fs=require('fs'),os=require('os'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..'),out=path.resolve(process.argv[3]||path.join(os.tmpdir(),'antsim_share_shots'));
fs.mkdirSync(out,{recursive:true});
const T={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(b)})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const fnv=t=>{let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
(async()=>{await new Promise(r=>srv.listen(0,r));
  const base=`http://localhost:${srv.address().port}`;
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const res={},errs=[];let ok=true;const check=(k,v,info)=>{res[k]=info===undefined?!!v:{ok:!!v,...info};if(!v)ok=false};
  const page=async tag=>{
    const ctx=br.createBrowserContext?await br.createBrowserContext():await br.createIncognitoBrowserContext();   // empty storage
    await ctx.overridePermissions(base,['clipboard-read','clipboard-write','clipboard-sanitized-write']).catch(()=>{});
    const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(`${tag}: ${e.message}`));pg.on('console',m=>{if(m.type()==='error')errs.push(`${tag}: ${m.text()}`)});
    await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    return{ctx,pg};
  };
  const vis=(pg,s)=>pg.evaluate(s=>{const e=document.querySelector(s);return!!e&&!e.hidden&&!!(e.offsetWidth||e.offsetHeight)},s);
  const pressed=(pg,s)=>pg.evaluate(s=>{const b=document.querySelector(`${s} [aria-pressed="true"]`);return b?b.dataset.v:null},s);

  /* 1. a shared world link opens New colony filled in (even under automation, without ?title=1), founds that exact world,
        then cleans the address; in local mode and with the sim in its worker */
  for(const wk of ['0','1']){
    const {ctx,pg}=await page('share'+wk);
    await pg.goto(`${base}/index.html?seed=acorn&sp=honeypot&bi=desert&map=M&pr=drought&aggr=10&pred=0&worker=${wk}`);await wait(2500);
    const pre={setup:await vis(pg,'#tsSetup'),sp:await pressed(pg,'#tsSpecies'),bi:await pressed(pg,'#tsBiome'),map:await pressed(pg,'#tsMap'),pr:await pressed(pg,'#tsPreset'),
      rival:await pressed(pg,'#tsRival'),pred:await pressed(pg,'#tsPred'),seed:await pg.$eval('#tsSeed',e=>e.value),note:await pg.$eval('#tsSetupNote',e=>e.textContent)};
    check(`w${wk}.sharedSetup`,pre.setup&&pre.sp==='honeypot'&&pre.bi==='desert'&&pre.map==='M'&&pre.pr==='drought'&&pre.rival==='10'&&pre.pred==='0'&&pre.seed==='acorn'&&/Shared world ready/.test(pre.note),pre);
    if(wk==='0')await pg.screenshot({path:path.join(out,'shared_setup.png')});
    await pg.click('#tsStart');await wait(3000);
    const st=await pg.evaluate(()=>{const A=window.antsim,s=A.state;return{seed:s.col.seed,species:s.col.species,biome:s.col.biome,map:A.S.map,aggr:A.S.aggr,pred:A.S.predators,W:s.W,search:location.search,title:!document.querySelector('#titleScr').hidden}});
    check(`w${wk}.sharedFounded`,!st.title&&st.seed===fnv('acorn')&&st.species==='honeypot'&&st.biome==='desert'&&st.map==='M'&&st.W===96&&st.aggr===10&&st.pred===false&&!/seed=/.test(st.search)&&/worker=/.test(st.search),st);
    await ctx.close();
  }

  /* 2. the Daily terrarium: today's UTC date, the same world every time */
  {const {ctx,pg}=await page('daily');
    await pg.goto(`${base}/index.html?title=1&worker=0`);await wait(2500);
    const want=await pg.evaluate(async()=>{const m=await import('/src/ui/share.js');return m.dailyWorld()});
    const read=async()=>({sp:await pressed(pg,'#tsSpecies'),bi:await pressed(pg,'#tsBiome'),map:await pressed(pg,'#tsMap'),pr:await pressed(pg,'#tsPreset'),seed:await pg.$eval('#tsSeed',e=>e.value),name:await pg.$eval('#tsName',e=>e.value),note:await pg.$eval('#tsSetupNote',e=>e.textContent)});
    await pg.click('#tsDaily');await wait(400);const a=await read();
    await pg.click('#tsBack');await wait(200);await pg.click('#tsNew');await wait(200);const blank=await pg.$eval('#tsSeed',e=>e.value);   // a plain New colony starts with a blank seed
    await pg.click('#tsBack');await wait(200);await pg.click('#tsDaily');await wait(300);const b=await read();
    const day=new Date().toISOString().slice(0,10),mon=new Date().toLocaleString('en-US',{month:'short',timeZone:'UTC'}),dd=new Date().getUTCDate();
    check('daily',want.day===day&&a.sp===want.species&&a.bi===want.biome&&a.map===want.map&&a.pr===want.preset&&a.seed===`daily-${day}`&&a.name===`Daily · ${mon} ${dd}`&&/Today's terrarium/.test(a.note)&&JSON.stringify(a)===JSON.stringify(b)&&['M','L'].includes(a.map),{day,setup:a});
    check('seedBlankOnNew',blank==='',{blank});
    await pg.screenshot({path:path.join(out,'daily_setup.png')});
    /* the setup screen's Share link: the link carries the world */
    await pg.click('#tsShare');await wait(400);
    const link=await pg.evaluate(async()=>{try{return await navigator.clipboard.readText()}catch(e){return document.querySelector('#ioTxt').value}});
    const u=new URL(link);check('setupShareLink',u.searchParams.get('seed')===`daily-${day}`&&u.searchParams.get('sp')===a.sp&&u.searchParams.get('bi')===a.bi&&u.searchParams.get('map')===a.map&&u.searchParams.get('pr')===a.pr,{link});
    await ctx.close()}

  /* 3 and 4: the keeper tools on a running colony (local mode, the title skipped as usual under automation) */
  {const {ctx,pg}=await page('tools');
    await pg.goto(`${base}/index.html?worker=0`);await wait(2500);
    if(await vis(pg,'#coach')){await pg.tap('#coachSkip');await wait(300)}
    const lbl=s=>pg.$eval(s,e=>e.textContent.trim());
    const found=async sp=>{await pg.evaluate(sp=>{window.antsim.init('balanced',{species:sp,biome:'forest',seed:12345})},sp);await wait(600)};
    /* 3. the food tool follows the species */
    await found('leafcutter');const leafL=await lbl('#foodLbl');
    await pg.tap('[data-tool="food"]');await wait(200);const hint=await lbl('#toolHintTxt');
    const cvBox=await pg.$eval('#cv',e=>{const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height}});
    const fq4a=await pg.evaluate(async()=>{const {sim}=await import('/src/sim/state.js');let n=0;for(let i=0;i<sim.N;i++)if(sim.fQ[i]===4)n++;return n});
    await pg.touchscreen.tap(cvBox.x+cvBox.w*.3,cvBox.y+cvBox.h*.3);await wait(200);
    const leafType=await pg.evaluate(async()=>{const {foodType}=await import('/src/ui/tools.js');const {sim}=await import('/src/sim/state.js');const src=(await import('/src/sim/commands.js')).CMD.food.toString();let n=0;for(let i=0;i<sim.N;i++)if(sim.fQ[i]===4)n++;return{foodType,leafCells:n,simKnowsLeaves:/type===4/.test(src)}});
    await pg.tap('[data-tool="food"]');await wait(150);const berryL=await lbl('#foodLbl');await pg.tap('[data-tool="food"]');await wait(150);const backL=await lbl('#foodLbl');
    await pg.tap('#toolDone');await wait(150);
    check('leafcutterLeaves',leafL==='Leaves'&&/Leaves/.test(hint)&&leafType.foodType===4&&berryL==='Berries'&&backL==='Leaves'&&(!leafType.simKnowsLeaves||leafType.leafCells>fq4a),{leafL,hint,berryL,backL,...leafType});
    await found('harvester');check('harvesterSeeds',await lbl('#foodLbl')==='Seeds',{label:await lbl('#foodLbl')});
    /* 4a. Nudge -> Trail -> Rally -> Nudge on the surface; a beacon tap reaches the sim */
    const seq=[];await pg.tap('[data-tool="nudge"]');await wait(100);seq.push(await lbl('#nudgeLbl'));
    for(let i=0;i<3;i++){await pg.tap('[data-tool="nudge"]');await wait(100);seq.push(await lbl('#nudgeLbl'))}
    check('nudgeCycle',seq.join(',')==='Nudge,Trail,Rally,Nudge',{seq});
    await pg.tap('[data-tool="nudge"]');await wait(100);   // Trail
    await pg.touchscreen.tap(cvBox.x+cvBox.w*.5,cvBox.y+cvBox.h*.6);await wait(200);
    const bc=await pg.evaluate(async()=>{const {CMD}=await import('/src/sim/commands.js');const {sim}=await import('/src/sim/state.js');return{has:!!CMD.beacon,beacon:sim.beacon?{kind:sim.beacon.kind}:null}});
    check('trailBeacon',!bc.has||(bc.beacon&&bc.beacon.kind==='trail'),bc);
    await pg.tap('#toolDone');await wait(150);
    /* 4b. tap the rival nest's crater: the Rival colony inspector with March on rival */
    await pg.evaluate(()=>window.antsim.setSpeed(0));
    const clear=(L,x,y)=>pg.evaluate(async(L,x,y)=>{const {sim}=await import('/src/sim/state.js');
      for(const a of [...sim.ants,...sim.rivals,...sim.worms,...sim.beetles,...sim.spiders,...sim.pits,...(sim.repletes||[])])if(Math.hypot(a.x-x,a.y-y)<4){a.x=x+9;a.y=y+(L==='U'?0:9)}},L,x,y);   // test only: nobody standing in the way
    const at=(L,x,y)=>pg.evaluate(async(L,x,y)=>{const cam=await import('/src/render/camera.js');const c=cam.cams[L];c.z=3;c.px=x;c.py=y;cam.clampCam(c,L);cam.setCam(L);/* zoom in on it, clear of the HUD */const cv=document.querySelector('#cv'),r=cv.getBoundingClientRect();return{x:r.left+cam.P(x)*r.width/cv.width,y:r.top+cam.Q(y)*r.height/cv.height}},L,x,y);
    const rv=await pg.evaluate(()=>({x:window.antsim.state.rival.x+.5,y:window.antsim.state.rival.y+.5}));await clear('S',rv.x,rv.y);
    {const p=await at('S',rv.x,rv.y);await pg.touchscreen.tap(p.x,p.y);await wait(400)}
    const ri={title:await lbl('#inspTitle'),open:await vis(pg,'#insp'),raid:await pg.$('#inspBody [data-act="raid"]')!==null};
    if(ri.raid){await pg.evaluate(()=>document.querySelector('#inspBody [data-act="raid"]').click());await wait(200)}
    check('rivalInspector',ri.open&&ri.title==='Rival colony'&&ri.raid,ri);
    await pg.screenshot({path:path.join(out,'rival_insp.png')});
    await pg.evaluate(()=>document.querySelector('#inspClose').click());await wait(150);
    /* 4c. underground, tap a chamber: the Chamber inspector with its job and size buttons */
    await pg.tap('#flip');await wait(700);
    const ch=await pg.evaluate(()=>{const s=window.antsim.state;let best=-1;s.CH.forEach((h,c)=>{if(c>0&&h.cells.length>=8&&!h.pending&&(!['granary','nursery','midden'].includes(h.role)||s.CH.filter(x=>x.role===h.role&&x.cells.length).length>1)&&(best<0||h.cells.length>s.CH[best].cells.length))best=c});const h=s.CH[best];return{c:best,x:h.cx+.5,y:h.cy+.5,name:h.name,role:h.role}});
    await clear('U',ch.x,ch.y);
    {const p=await at('U',ch.x,ch.y);await pg.touchscreen.tap(p.x,p.y);await wait(400)}
    const ci={title:await lbl('#inspTitle'),open:await vis(pg,'#insp'),roles:await pg.$$eval('#inspBody [data-act="role"]',b=>b.map(x=>x.dataset.v)),lock:await pg.$('#inspBody [data-act="lock"]')!==null,
      rows:await pg.$$eval('#inspBody .irows span',s=>s.map(x=>x.textContent))};
    const roleTo=ch.role==='spare'?'midden':'spare';
    await pg.evaluate(r=>document.querySelector(`#inspBody [data-act="role"][data-v="${r}"]`).click(),roleTo);await wait(350);
    await pg.evaluate(()=>document.querySelector('#inspBody [data-act="lock"]').click());await wait(350);
    const after=await pg.evaluate(async c=>{const {CMD}=await import('/src/sim/commands.js');const h=window.antsim.state.CH[c];return{role:h.role,locked:!!h.locked,simHas:!!CMD.setChamberRole&&!!CMD.toggleChamberLock,lockBtn:document.querySelector('#inspBody [data-act="lock"]').textContent}},ch.c);
    check('chamberInspector',ci.open&&ci.title===(ch.name||ci.title)&&ci.roles.join()==='granary,nursery,midden,spare'&&ci.lock&&ci.rows.includes('Temperature')&&ci.rows.includes('Ceiling')&&(!after.simHas||(after.role===roleTo&&after.locked&&after.lockBtn==='Allow widening')),{ch,...ci,after});
    await pg.screenshot({path:path.join(out,'chamber_insp.png')});
    await pg.evaluate(()=>document.querySelector('#inspClose').click());await wait(150);
    /* 4d. split view from the HUD, on and off */
    await pg.tap('#splitHud');await wait(400);const on=await pg.evaluate(()=>({split:!!window.antsim.page.split,btn:document.querySelector('#splitBtn').getAttribute('aria-pressed')}));
    await pg.screenshot({path:path.join(out,'split.png')});
    await pg.tap('#splitHud');await wait(300);const off=await pg.evaluate(()=>!!window.antsim.page.split);
    check('splitView',on.split&&on.btn==='true'&&!off,{on,off});
    /* 4e. the Postcard snapshot: both views on one card, as a PNG */
    await pg.evaluate(()=>window.antsim.setSpeed(1));await wait(300);
    await pg.evaluate(()=>document.querySelector('#snapBtn').click());await wait(300);
    await pg.tap('#snapPost');await wait(1500);
    const pc=await pg.evaluate(()=>{const i=document.querySelector('#snapImg');return{png:i.src.startsWith('data:image/png'),w:i.naturalWidth,h:i.naturalHeight,pressed:document.querySelector('#snapPost').getAttribute('aria-pressed')}});
    check('postcard',pc.png&&pc.w>200&&pc.h>pc.w&&pc.pressed==='true',pc);
    {const b64=await pg.evaluate(()=>document.querySelector('#snapImg').src.split(',')[1]);fs.writeFileSync(path.join(out,'postcard.png'),Buffer.from(b64,'base64'))}
    await pg.tap('#snapClose');await wait(150);
    /* 4f. the Sandbox lab's buttons all run; the Stats panel's world link */
    const nErr=errs.length;
    await pg.evaluate(()=>{document.querySelector('#labBtn').click();for(const b of document.querySelectorAll('#labGrid [data-lab]'))b.click()});await wait(800);
    const lab=await pg.evaluate(async()=>{const {CMD}=await import('/src/sim/commands.js');return{open:!document.querySelector('#labGrid').hidden,n:document.querySelectorAll('#labGrid [data-lab]').length,simHas:!!CMD.sandbox,sandbox:!!window.antsim.state.col.sandbox,stats:/\(Sandbox\)/.test(window.antsim.statsText)}});
    check('sandboxLab',lab.open&&lab.n===8&&errs.length===nErr&&(!lab.simHas||lab.sandbox),lab);
    await pg.evaluate(()=>{document.querySelector('#statsBtn').click();document.querySelector('#statsMoreBtn').click()});await wait(300);
    await pg.evaluate(()=>document.querySelector('#shareWorld').click());await wait(400);
    const sl=await pg.evaluate(async()=>{try{return await navigator.clipboard.readText()}catch(e){return document.querySelector('#ioTxt').value}});
    const su=new URL(sl),sd=await pg.evaluate(()=>({seed:String(window.antsim.state.col.seed),sp:window.antsim.state.col.species,bi:window.antsim.state.col.biome,map:window.antsim.S.map}));
    check('statsShareLink',su.searchParams.get('seed')===sd.seed&&su.searchParams.get('sp')===sd.sp&&su.searchParams.get('bi')===sd.bi&&su.searchParams.get('map')===sd.map,{link:sl});
    await ctx.close()}

  res.errors=errs;if(errs.length)ok=false;res.ok=ok;
  console.log(JSON.stringify(res,null,1));
  await br.close();srv.close();process.exit(ok?0:1);
})().catch(e=>{console.error(e);process.exit(1)});
