// v1.7 graphics check of the real page (headless Chrome, phone size, local sim): single and split views, the camera
// helpers, the living horizon, and the new things drawn (repletes, sprouts, rally flag, fireflies, carried brood stages),
// both from placeholder shapes and from (stand-in) pack sprites.
//   node graphics_check.js <folder>            index.html over http
//   node graphics_check.js <folder> --shots    also writes gx_*.png next to this file (gitignored; delete when done)
// Prints a JSON report; exits 1 on any failure or any page/console error.
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..'),shots=process.argv.includes('--shots');
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);
  fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(b)})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const pg=await br.newPage();const errors=[];
  pg.on('pageerror',e=>errors.push(String(e.message||e)));pg.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text())});
  await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await pg.goto(`http://localhost:${srv.address().port}/index.html?worker=0`,{waitUntil:'load'});await wait(2000);
  const R={checks:{}};const ok=(k,v,x)=>{R.checks[k]={ok:!!v,...(x||{})}};
  if(await pg.evaluate(()=>{const c=document.querySelector('#coach');return!!(c&&!c.hidden&&c.offsetParent)})){await pg.tap('#coachSkip');await wait(400)}
  const shot=async n=>{if(shots)await pg.screenshot({path:path.join(__dirname,`gx_${n}.png`)})};
  // the page's own module instances (same URLs as main.js imports), and a pause so the test's settings hold
  await pg.evaluate(async()=>{
    const M=window.__gx={};for(const [k,u] of [['view','/src/view.js'],['cam','/src/render/camera.js'],['ren','/src/render/render.js'],['st','/src/sim/state.js'],['lay','/src/render/layers.js']])M[k]=await import(u);
    M.page=M.view.page;M.sim=M.st.sim;M.page.paused=true;
    /* halves of the canvas: distinct colours and mean colour */
    M.halves=()=>{const c=document.querySelector('#cv'),x=document.createElement('canvas');x.width=64;x.height=64;const g=x.getContext('2d');g.drawImage(c,0,0,64,64);
      const d=g.getImageData(0,0,64,64).data,out=[];for(const [y0,y1] of [[0,30],[34,64]]){const set=new Set();let r=0,gg=0,b=0,n=0;
        for(let y=y0;y<y1;y++)for(let xx=0;xx<64;xx+=2){const i=(y*64+xx)*4;set.add((d[i]>>4)<<8|(d[i+1]>>4)<<4|d[i+2]>>4);r+=d[i];gg+=d[i+1];b+=d[i+2];n++}
        out.push({colours:set.size,mean:[r/n|0,gg/n|0,b/n|0]})}return out};
    M.frame=()=>{M.ren.render(performance.now())};
  });
  const ev=(f,...a)=>pg.evaluate(f,...a);
  const frames=async n=>{for(let i=0;i<n;i++)await ev(()=>window.__gx.frame())};
  // ---- single view, both views; the camera is exactly as before (full canvas)
  for(const v of ['S','U']){
    await ev(v=>{const M=window.__gx;M.page.split=false;window.antsim.setView(v)},v);await wait(700);await frames(2);
    const h=await ev(()=>window.__gx.halves()),cam=await ev(v=>{const M=window.__gx,C=M.cam,cv=document.querySelector('#cv'),s=M.sim;C.setCam(v);
      let kk=Math.min(cv.width/s.W,cv.height/s.H);if(kk>=4)kk=Math.floor(kk);const b=C.viewBounds(v);
      return{kfit:C.kfit,want:kk,b,viewAt:C.viewAt(cv.getBoundingClientRect().top+5),view:M.page.view}},v);
    ok('single_'+v,h[0].colours>6&&h[1].colours>6&&cam.kfit===cam.want&&cam.b.y0===0&&cam.viewAt===v&&cam.view===v,{halves:h,cam});
    await shot('single_'+v);
  }
  // ---- split view: both panes drawn, distinct, cameras fit inside their own panes, viewAt maps top/bottom
  await ev(()=>{const M=window.__gx;M.page.split=true;M.cam.resetCam('S');M.cam.resetCam('U')});await frames(3);await wait(300);
  {const h=await ev(()=>window.__gx.halves()),cam=await ev(()=>{const M=window.__gx,C=M.cam,cv=document.querySelector('#cv'),r=cv.getBoundingClientRect(),s=M.sim,o={};
      for(const v of ['S','U']){C.setCam(v);const b=C.viewBounds(v);o[v]={b,top:C.Q(0),bot:C.Q(s.H),left:C.P(0),right:C.P(s.W),fits:C.Q(0)>=b.y0-1&&C.Q(s.H)<=b.y0+b.h+1}}
      o.atTop=C.viewAt(r.top+r.height*.25);o.atBot=C.viewAt(r.top+r.height*.75);o.gap=o.U.b.y0-(o.S.b.y0+o.S.b.h);o.divH=C.divH();
      /* screen -> world -> screen round trip in the bottom pane */
      C.setCam('U');const yy=o.U.b.y0+o.U.b.h*.5,wy=(yy-C.oy)/C.k;o.round=Math.abs(C.Q(wy)-yy)<1e-6&&wy>0&&wy<s.H;return o});
    const diff=h[0].mean.reduce((a,v,i)=>a+Math.abs(v-h[1].mean[i]),0);
    ok('split_drawn',h[0].colours>6&&h[1].colours>6&&diff>12,{halves:h,meanDiff:diff});
    ok('split_camera',cam.S.fits&&cam.U.fits&&cam.atTop==='S'&&cam.atBot==='U'&&cam.gap===2*cam.divH&&cam.round,cam);
    await shot('split');}
  // ---- the new things, placeholders first, then stand-in pack sprites; day and night, rain and dry, both biomes
  const setup=await ev(()=>{const M=window.__gx,s=M.sim,W=s.W;
    let cell=-1,gran=-1;for(const ch of s.CH)for(const i of ch.cells){if(cell<0&&s.soil[i]===0&&s.soil[i-W]>0)cell=i;if(gran<0&&ch.role==='granary')gran=i}
    if(cell<0)cell=s.CH[0].cells[0];if(gran<0)gran=cell;
    s.repletes=[{kind:'replete',id:1,x:cell%W,y:(cell/W)|0,ch:0,amt:2,max:8,L:'U'},{kind:'replete',id:2,x:cell%W+1,y:(cell/W)|0,ch:0,amt:8,max:8,L:'U'}];
    s.sprouts=[{x:gran%W,y:(gran/W)|0,ch:1,t:20}];
    s.beacon={kind:'rally',x:s.ex+4,y:s.ey+2,t:30,maxT:45};
    const u=s.ants.filter(a=>a.L==='U'),sa=s.ants.filter(a=>a.L==='S');
    if(u[0]){u[0].carry=3;u[0].cstage=1}if(u[1]){u[1].carry=3;u[1].cstage=2}if(sa[0]){sa[0].carry=3;sa[0].cstage=2}
    if(u[0]){const i=(u[0].y|0)*W+(u[0].x|0);if(s.water&&s.soil[i]===0)s.water[i]=1}   // a wader, for the ripple
    s.CH.forEach((ch,j)=>{if(j>0)ch.locked=j===1});
    /* which sprite key carried() asks for */
    const SM=window.SpriteManager,keys=[],d0=SM.draw;SM.draw=function(c,key,...r){keys.push(key);return d0.call(this,c,key,...r)};
    const cx=document.createElement('canvas').getContext('2d');for(const st of [0,1,2])SM.carried(cx,{carry:3,cstage:st},5,5,8);SM.carried(cx,{carry:3,item:{stage:1}},5,5,8);SM.draw=d0;
    return{cell,gran,carriedKeys:keys,ants:[u.length,sa.length]}});
  ok('carried_stage',setup.carriedKeys.join()==='egg,larva,pupa,larva',setup);
  const scene=async(name,o)=>ev((o)=>{const M=window.__gx,s=M.sim,errs=[];
    Object.assign(s.col,o.col||{});if(o.biome){s.col.biome=o.biome;window.SpriteManager.setBiome(o.biome)}
    if(o.zoomU){const a=s.ants.find(a=>a.L==='U'&&a.carry===3)||s.ants.find(a=>a.L==='U');if(a)Object.assign(M.cam.cams.U,{z:6,px:a.x,py:a.y})}else M.cam.resetCam('U');
    if(o.top)Object.assign(M.cam.cams.U,{z:2.5,px:s.ex,py:6});
    for(const sp of [false,true]){M.page.split=sp;try{M.frame();window.antsim.setView('U');M.frame();window.antsim.setView('S');M.frame()}catch(e){errs.push(String(e&&e.stack||e))}}
    return{errs,halves:M.halves()}},o);
  const SC=[['day_forest',{biome:'forest',col:{light:1,rain:0,season:'Summer',plugged:false}}],
    ['night_forest',{biome:'forest',col:{light:.42,rain:0,season:'Summer'}}],
    ['night_jungle_zoom',{biome:'jungle',col:{light:.45,rain:0,season:'Summer'},zoomU:true}],
    ['dusk_desert_rain',{biome:'desert',col:{light:.76,rain:.7,wet:.6,season:'Autumn',plugged:true},top:true}],
    ['horizon_day',{biome:'forest',col:{light:.95,rain:0,season:'Summer',plugged:false,mound:30},top:true}],
    ['horizon_night',{biome:'forest',col:{light:.42,rain:0,season:'Spring',plugged:false},top:true}]];
  const SMfake=()=>ev(()=>{const SM=window.SpriteManager,mk=(w,h,c)=>{const x=document.createElement('canvas');x.width=w;x.height=h;const g=x.getContext('2d');g.fillStyle=c;g.fillRect(1,1,w-2,h-2);return x};
    const R=SM.res||1;window.__gx.saved={};for(const [k,w,h,c] of [['replete',9,9,'#d89030'],['rally_flag',6,9,'#d8403a'],['sprout',3,4,'#9ad65a'],['firefly',3,3,'#ffe878'],['larva',3,3,'#f1e7cf'],['pupa',3,4,'#e3c99a']]){
      window.__gx.saved[k]=SM.spr[k];SM.spr[k]={w:w*R,h:h*R,frames:[0,1,2,3].map(()=>mk(w*R,h*R,c))}}});
  const SMplain=()=>ev(()=>{const SM=window.SpriteManager;window.__gx.saved0={};for(const k of ['replete','rally_flag','sprout','firefly','larva','pupa']){window.__gx.saved0[k]=SM.spr[k];delete SM.spr[k]}});
  const SMrestore=()=>ev(()=>{const SM=window.SpriteManager,S0=window.__gx.saved0||{};for(const k of Object.keys(S0))if(S0[k])SM.spr[k]=S0[k];else delete SM.spr[k]});
  for(const [mode,prep] of [['placeholder',SMplain],['packed',SMfake]]){
    await prep();const res={};let good=true;
    for(const [n,o] of SC){const r=await scene(n,o);res[n]={errs:r.errs,top:r.halves[0].colours,bot:r.halves[1].colours};if(r.errs.length)good=false;
      if(shots&&(mode==='placeholder'||n==='night_jungle_zoom')){await ev(()=>{window.__gx.page.split=true;window.__gx.frame()});await shot(`${mode}_${n}`)}}
    ok('entities_'+mode,good,res);
    if(mode==='packed')await SMrestore();
  }
  // ---- the fireflies, beacon and replete calls actually draw (count draw calls through the SpriteManager methods)
  {const r=await ev(()=>{const M=window.__gx,s=M.sim,SM=window.SpriteManager,n={firefly:0,flag:0,replete:0,sprout:0};
    const keep={};for(const k of Object.keys(n)){keep[k]=SM[k];SM[k]=function(...a){n[k]++;return keep[k].apply(this,a)}}
    Object.assign(s.col,{light:.42,rain:0,season:'Summer',biome:'forest'});M.page.split=true;M.cam.resetCam('S');M.cam.resetCam('U');M.frame();
    for(const k of Object.keys(n))SM[k]=keep[k];return n});
    ok('entities_drawn',r.firefly>=8&&r.flag===1&&r.replete===2&&r.sprout===1,r)}
  // ---- back to a single view: the camera is the full canvas again
  {const r=await ev(()=>{const M=window.__gx,C=M.cam;M.page.split=false;M.frame();C.setCam('S');return{b:C.viewBounds('S'),h:document.querySelector('#cv').height,oyOk:Math.abs(C.Q(M.sim.H/2)-document.querySelector('#cv').height/2)<=1+C.k}});
    ok('unsplit',r.b.y0===0&&r.b.h===r.h,r)}
  await ev(()=>{const M=window.__gx;M.page.paused=false});await wait(600);
  R.errors=errors;R.ok=Object.values(R.checks).every(c=>c.ok)&&!errors.length;
  console.log(JSON.stringify(R,null,1));await br.close();srv.close();process.exit(R.ok?0:1);
})().catch(e=>{console.error(e);process.exit(1)});
