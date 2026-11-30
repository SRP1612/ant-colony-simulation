// Every picture in the instruction booklet, taken straight from the game at phone size (390x844 @2x), served over http.
//   node tools/booklet/shots.js [repoRoot] [--only=name,name]
// Writes docs/booklet/shots/*.jpg (game screens), docs/booklet/sprites/*.png (the pack's sprites, enlarged) and
// docs/booklet/shots/layout.json (where the HUD controls sit on the annotated screens, as fractions of the screen).
// Every scene founds its colony from a fixed seed and seeds Math.random (cosmetic only), so rebuilds look the same.
// puppeteer-core comes from tools/test (run `npm install` there once).
const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:path.join(__dirname,'..','..'));
const puppeteer=require(require.resolve('puppeteer-core',{paths:[path.join(root,'tools','test'),__dirname]}));
const only=(process.argv.find(a=>a.startsWith('--only='))||'').slice(7).split(',').filter(Boolean);
const OUT=path.join(root,'docs','booklet','shots'),SPR=path.join(root,'docs','booklet','sprites');
const CHROME=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const MIME={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(b)})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const HIDE='#coach,#toast,#noteBox,#pinBox{display:none!important}';

(async()=>{
  await new Promise(r=>srv.listen(0,r));fs.mkdirSync(OUT,{recursive:true});fs.mkdirSync(SPR,{recursive:true});
  const br=await puppeteer.launch({executablePath:CHROME,headless:'new'});
  const errs=[],layout={};
  const fresh=async()=>{   // a new page per scene: no dialog, toast or camera state leaks between pictures
    const pg=await br.newPage();await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    pg.on('pageerror',e=>errs.push(String(e.message||e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
    await pg.evaluateOnNewDocument(()=>{let s=42;Math.random=()=>(s=(s*16807)%2147483647)/2147483647});
    await pg.goto(`http://localhost:${srv.address().port}/index.html`);
    await pg.waitForFunction(()=>window.antsim&&window.SpriteManager&&window.SpriteManager.spr&&window.SpriteManager.spr.worker&&window.SpriteManager.res===2,{timeout:20000});
    await wait(600);return pg;
  };
  /* found a seeded colony and run it; o: {map,species,biome,preset,seed,secs,season,view,z,focus:'nest'|[x,y]} */
  const scene=(pg,o)=>pg.evaluate(async o=>{
    const A=window.antsim,st=await import('/src/sim/state.js'),cam=await import('/src/render/camera.js'),sim=st.sim;
    A.setSpeed(0);A.S.map=o.map||'M';A.S.season=o.season||'auto';A.S.predators=o.predators!==false;
    Object.assign(A.S,o.S||{});
    A.init(o.preset||'balanced',{species:o.species||'harvester',biome:o.biome||'forest',seed:o.seed||7});
    for(let i=0,n=Math.round((o.secs||60)*30);i<n;i++)A.tick(1/30);
    if(o.view)A.setView(o.view);
    return{W:sim.W,H:sim.H,ex:sim.ex,ey:sim.ey,ants:sim.ants.length};
  },o);
  const look=(pg,v,z,fx,fy)=>pg.evaluate(async(v,z,fx,fy)=>{const cam=await import('/src/render/camera.js'),c=cam.cams[v];c.z=z;if(fx!=null){c.px=fx;c.py=fy}cam.clampCam(c);cam.updateFit()},v,z,fx,fy);
  const tick=(pg,secs)=>pg.evaluate(n=>{for(let i=0;i<n;i++)window.antsim.tick(1/30)},Math.round(secs*30));
  const snap=async(pg,name,clean)=>{await pg.evaluate(c=>{if(c)document.body.classList.add('photo');const b=document.querySelector('#speedBtn');b.textContent='1×';b.classList.remove('paused')},clean);   // the sim is paused for the shot; the HUD shows it running at 1x, as a player sees it
  await wait(700);await pg.screenshot({path:path.join(OUT,name+'.jpg'),type:'jpeg',quality:86});console.error('shot',name)};
  const rects=(pg,sels)=>pg.evaluate(sels=>{const o={};for(const [k,s] of Object.entries(sels)){const e=document.querySelector(s);if(!e||!e.offsetParent&&getComputedStyle(e).position!=='fixed')continue;const r=e.getBoundingClientRect();if(r.width<1)continue;o[k]=[r.left/390,r.top/844,r.width/390,r.height/844].map(v=>+v.toFixed(4))}return o},sels);
  const want=n=>!only.length||only.includes(n);
  const run=async(name,fn)=>{if(!want(name))return;const pg=await fresh();try{await pg.addStyleTag({content:HIDE});await fn(pg)}catch(e){errs.push(name+': '+e.message);console.error(name,e)}await pg.close()};

  /* ---------- the cover and the two annotated screens ---------- */
  await run('cover',async pg=>{const s=await scene(pg,{map:'M',seed:21,secs:290});await look(pg,'S',3.2,s.ex+.5,s.ey+2);await snap(pg,'cover',true)});
  await run('surface',async pg=>{const s=await scene(pg,{map:'M',seed:7,secs:300});await look(pg,'S',1);await snap(pg,'surface');
    layout.surface=await rects(pg,{stats:'#statsBtn',flip:'#flip',goals:'#goalsBtn',mute:'#muteBtn',split:'#splitHud',icons:'#hudIcons',legend:'#legend',speed:'#speedBtn',handle:'#handle',dock:'#dock .tools'});
    layout.surface.nest=[(s.ex+.5)/s.W,null];});
  await run('under',async pg=>{await scene(pg,{map:'M',seed:7,secs:240,view:'U'});await look(pg,'U',1);await snap(pg,'under');
    layout.under=await rects(pg,{jump:'#jump',legendU:'#legendU',flip:'#flip',dock:'#dock .tools',speed:'#speedBtn',stats:'#statsBtn'})});
  /* the v1.5 underground: hand-carved tunnels reveal what is buried; zoom on a find */
  await run('deep',async pg=>{await scene(pg,{map:'M',seed:11,secs:1});
    const f=await pg.evaluate(async()=>{const A=window.antsim,sim=(await import('/src/sim/state.js')).sim,W=sim.W,H=sim.H;
      const line=(x0,y0,x1,y1)=>{const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));for(let s=0;s<=n;s++)A.handCarve(Math.round(x0+(x1-x0)*s/n),Math.round(y0+(y1-y0)*s/n),s===0)};
      line(sim.ex,20,6,Math.round(H*.55));line(6,Math.round(H*.55),W-7,Math.round(H*.62));line(W-7,Math.round(H*.62),Math.round(W*.6),H-6);line(sim.ex+3,14,W-6,Math.round(H*.3));
      for(let i=0;i<30*250;i++)A.tick(1/30);
      const L=sim.ug.filter(it=>(it.st&1)&&!(it.st&4)),score=it=>({fossil:5,grub:4,root_mass:3,boulder:2,clay:2,buried_stone:1}[it.k]||0);
      let best=null,bs=-1;for(const it of L){let s=0;for(const o of L)if(Math.abs(o.x-it.x)<14&&Math.abs(o.y-it.y)<10)s+=score(o);if(s>bs){bs=s;best=it}}
      A.setView('U');return best?[best.x+2,best.y+2]:[W/2,H/2]});
    await look(pg,'U',3.4,f[0],f[1]);await snap(pg,'deep',true)});
  /* ---------- dock tools, sheet, dialogs ---------- */
  await run('dock',async pg=>{await scene(pg,{map:'M',seed:7,secs:20});const d=await pg.$('#dock');await wait(500);await d.screenshot({path:path.join(OUT,'dock_S.jpg'),type:'jpeg',quality:90});
    await pg.evaluate(()=>window.antsim.setView('U'));await wait(800);await d.screenshot({path:path.join(OUT,'dock_U.jpg'),type:'jpeg',quality:90});console.error('shot dock')});
  await run('sheet',async pg=>{await scene(pg,{map:'M',seed:7,secs:30});await pg.evaluate(()=>document.querySelector('#handle').click());await wait(900);await snap(pg,'sheet1');
    await pg.evaluate(()=>{const s=document.querySelector('#sheet');s.scrollTop=s.scrollHeight});await snap(pg,'sheet2')});
  /* v1.6: the title screen and its New colony setup (opened by hand: automation skips it at launch) */
  await run('title',async pg=>{await scene(pg,{map:'M',seed:7,secs:200});await pg.evaluate(()=>window.antsim.openTitle());await wait(900);await snap(pg,'title',true)});
  await run('tsetup',async pg=>{await scene(pg,{map:'M',seed:7,secs:30});await pg.evaluate(()=>{window.antsim.openTitle();document.querySelector('#tsNew').click();
    for(const s of ['#tsSpecies [data-v="leafcutter"]','#tsBiome [data-v="jungle"]','#tsMap [data-v="M"]'])document.querySelector(s).click();document.querySelector('#tsName').value='Fern Gully'});await wait(600);await snap(pg,'tsetup',true)});
  await run('newcol',async pg=>{await wait(300);await pg.evaluate(()=>document.querySelector('#openSlots').click());await wait(700);
    await snap(pg,'slots');
    await pg.evaluate(()=>{const b=[...document.querySelectorAll('#slotList button')].filter(b=>/New colony/.test(b.textContent)&&b.offsetParent)[1];b.click()});await wait(700);
    await pg.evaluate(()=>{document.querySelector('#tsSpecies [data-v="leafcutter"]')?.click();document.querySelector('#tsBiome [data-v="jungle"]')?.click();document.querySelector('#tsMap [data-v="M"]')?.click();document.querySelector('#tsName').value='Fern Gully'});await snap(pg,'newcol',true)});
  /* ---------- goals, alerts, coach, stats, inspector ---------- */
  await run('coach',async pg=>{await pg.addStyleTag({content:'#coach,#pinBox{display:block!important}'});await scene(pg,{map:'S',seed:3,secs:20});
    await pg.evaluate(()=>window.antsim.goalsUI.coachStart(true));await wait(500);await snap(pg,'coach')});
  await run('goals',async pg=>{await scene(pg,{map:'M',seed:7,secs:300});await pg.evaluate(()=>window.antsim.goalsUI.openGoals());await snap(pg,'goals')});
  await run('alert',async pg=>{await pg.addStyleTag({content:'#noteBox{display:block!important}'});await scene(pg,{map:'M',seed:7,secs:60});
    await pg.evaluate(()=>{document.querySelectorAll('#noteBox .ncard').forEach(e=>e.remove());const g=window.antsim.goalsUI;g.raiseAlert('raid');});await wait(300);
    await pg.evaluate(()=>{const s=window.antsim.state;delete s.col.goals.done.forage;s.col.foodIn=120;for(let i=0;i<40;i++)window.antsim.tick(1/30)});await snap(pg,'alert')});
  await run('stats',async pg=>{await scene(pg,{map:'M',seed:7,secs:300});await pg.evaluate(()=>document.querySelector('#statsBtn').click());await wait(900);await snap(pg,'stats');
    await pg.evaluate(()=>document.querySelector('#statsMoreBtn').click());await wait(600);await pg.evaluate(()=>{const s=document.querySelector('#stats');s.scrollTop=420});await snap(pg,'stats_more')});
  await run('insp',async pg=>{await scene(pg,{map:'M',seed:7,secs:300});
    const a=await pg.evaluate(()=>{const s=window.antsim.state,f=s.ants.find(a=>a.L==='S'&&a.role==='forager'&&a.carry===1)||s.ants.find(a=>a.L==='S'&&a.role==='forager');window.antsim.openInsp(f);return[f.x,f.y]});
    await look(pg,'S',4,a[0],a[1]+3);await snap(pg,'insp')});
  await run('insp_u',async pg=>{await scene(pg,{map:'M',seed:7,secs:200,view:'U'});
    const a=await pg.evaluate(()=>{const s=window.antsim.state,f=s.ants.find(a=>a.L==='U'&&a.role==='nurse'&&a.carry===3)||s.ants.find(a=>a.L==='U'&&a.role==='nurse');window.antsim.openInsp(f);return[f.x,f.y]});
    await look(pg,'U',4,a[0],a[1]+3);await snap(pg,'insp_u')});
  /* ---------- biomes, light, weather, seasons ---------- */
  for(const [b,sp] of [['forest','harvester'],['desert','fire'],['jungle','leafcutter']])
    await run('biome_'+b,async pg=>{const s=await scene(pg,{map:'M',seed:11,secs:300,biome:b,species:sp});await look(pg,'S',1.6,s.ex+.5,s.ey);await snap(pg,'biome_'+b,true)});
  await run('night',async pg=>{const s=await scene(pg,{map:'M',seed:11,secs:90});await pg.evaluate(async()=>{(await import('/src/sim/state.js')).sim.col.light=.42});await look(pg,'S',2,s.ex+.5,s.ey);await snap(pg,'night',true)});
  await run('rain',async pg=>{const s=await scene(pg,{map:'M',seed:11,secs:300});await pg.evaluate(async()=>{const c=(await import('/src/sim/state.js')).sim.col;c.rain=.85;c.wet=.8});await look(pg,'S',2,s.ex+.5,s.ey);await snap(pg,'rain',true)});
  await run('autumn',async pg=>{const s=await scene(pg,{map:'M',seed:11,secs:300,season:'Autumn'});await look(pg,'S',2.2,s.ex+8,s.ey-6);await snap(pg,'autumn',true)});
  /* ---------- predators ---------- */
  await run('spider',async pg=>{const s=await scene(pg,{map:'M',seed:5,secs:90});
    const p=await pg.evaluate(()=>{const A=window.antsim,s=A.state,f=s.ants.filter(a=>a.L==='S'&&a.role==='forager').sort((a,b)=>Math.hypot(b.x-s.W/2,b.y-s.H*.56)-Math.hypot(a.x-s.W/2,a.y-s.H*.56))[0];A.spawnSpider(f.x+4,f.y+3);for(let i=0;i<20;i++)A.tick(1/30);const sp=A.pred.spiders[0];A.spinWeb(sp.x-3,sp.y+1);return[sp.x,sp.y]});
    await look(pg,'S',4.5,p[0],p[1]);await snap(pg,'spider',true)});
  await run('pit',async pg=>{await scene(pg,{map:'M',seed:9,secs:300,biome:'desert',species:'fire'});
    const p=await pg.evaluate(()=>{const A=window.antsim,P=A.pred.pits,s=A.state;P.sort((a,b)=>Math.hypot(a.x-s.W/2,a.y-s.H*.56)-Math.hypot(b.x-s.W/2,b.y-s.H*.56));A.openInsp(P[0]);return[P[0].x,P[0].y]});
    await look(pg,'S',5,p[0],p[1]+2);await snap(pg,'pit')});
  await run('raid',async pg=>{const s=await scene(pg,{map:'S',seed:13,secs:280,preset:'turf',species:'fire'});
    await pg.evaluate(()=>{window.antsim.launchRaid();for(let i=0;i<30*14;i++)window.antsim.tick(1/30)});await look(pg,'S',1.8,s.W*.7,s.H*.25);await snap(pg,'raid',true)});
  /* ---------- big maps and the generated world ---------- */
  await run('xxl',async pg=>{const s=await scene(pg,{map:'XXL',seed:17,secs:60});await look(pg,'S',3,s.ex-10,s.ey-12);await snap(pg,'xxl');
    layout.xxl=await rects(pg,{mini:'#mini',fit:'#fitBtn'})});
  await run('xxl_far',async pg=>{const s=await scene(pg,{map:'XXL',seed:17,secs:10});await look(pg,'S',1);await snap(pg,'xxl_far',true)});
  await run('prop',async pg=>{const s=await scene(pg,{map:'M',seed:11,secs:60});
    const p=await pg.evaluate(async()=>{const st=await import('/src/sim/state.js'),ins=await import('/src/ui/inspector.js'),sim=st.sim;
      const L=sim.props.filter(p=>p.k==='log').sort((a,b)=>Math.hypot(a.x-sim.ex,a.y-sim.ey)-Math.hypot(b.x-sim.ex,b.y-sim.ey));const p=L[0];ins.openInsp(ins.propInspObj(p));return[p.x,p.y]});
    await look(pg,'S',4,p[0],p[1]+2);await snap(pg,'prop')});
  await run('nest_old',async pg=>{await scene(pg,{map:'M',seed:7,secs:600,view:'U',S:{speed:1}});await look(pg,'U',1);await snap(pg,'nest_old',true)});

  /* ---------- the pack's sprites, enlarged without smoothing ---------- */
  if(want('sprites')){const pg=await fresh();
    const keys=['worker','callow','soldier','queen','alate','leafcutter_worker','leafcutter_soldier','leafcutter_queen','fire_worker','fire_soldier','fire_queen',
      'honeypot_worker','honeypot_soldier','honeypot_queen','replete','rally_flag','sprout','firefly',
      'rival_worker','rival_soldier','beetle','spider','worm','aphid','antlion_pit','web',
      'egg','larva','pupa','seed','berry','honeydew','cactus_fruit','meat','leaf','fungus_garden','corpse','waste','root','dirt',
      'entrance','entrance_plugged','rival_entrance','log','stone','pebbles','twig','leaf_litter','mushrooms','grass_tuft',
      'buried_stone','boulder','fossil','root_mass','grub','clay'];
    const got=await pg.evaluate(keys=>{const SM=window.SpriteManager,o={};
      for(const k of keys){const s=SM.spr[k];if(!s)continue;const im=s.idle?s.idle[6][0]:s.dirs?s.dirs[6][0]:s.frames[0];const z=6,c=document.createElement('canvas');c.width=im.width*z;c.height=im.height*z;
        const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(im,0,0,c.width,c.height);o[k]={png:c.toDataURL('image/png'),w:im.width,h:im.height}}
      return o},keys);
    for(const [k,v] of Object.entries(got))fs.writeFileSync(path.join(SPR,k+'.png'),Buffer.from(v.png.split(',')[1],'base64'));
    layout.sprites=Object.fromEntries(Object.entries(got).map(([k,v])=>[k,[v.w,v.h]]));
    console.error('sprites',Object.keys(got).length,'missing',keys.filter(k=>!got[k]).join(' ')||'none');await pg.close()}

  const lf=path.join(OUT,'layout.json');let old={};try{old=JSON.parse(fs.readFileSync(lf,'utf8'))}catch(e){}
  fs.writeFileSync(lf,JSON.stringify({...old,...layout},null,1));
  console.log(JSON.stringify({errors:errs},null,1));
  await br.close();srv.close();process.exit(errs.length?1:0);
})();
