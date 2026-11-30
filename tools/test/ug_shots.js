// Underground screenshots (v1.5): each biome after N sim-minutes of digging (default 12), in the underground view,
// zoomed out (fit), zoomed in on the nest, and zoomed in on a revealed find, at phone size (390x844 @2x).
//   node ug_shots.js <folder> [outDir] [--minutes=N] [--map=M] [--seed=N] [--carve]
// --carve also hand-carves a few tunnels through the soil first, to show more of what is buried.
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..'),out=path.resolve(process.argv[3]&&!process.argv[3].startsWith('--')?process.argv[3]:path.join(__dirname,'ug_shots'));
const opt=n=>{const a=process.argv.find(x=>x.startsWith('--'+n+'='));return a?a.split('=')[1]:null},flag=n=>process.argv.includes('--'+n);
const MIME={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(b)})});
(async()=>{
  await new Promise(r=>srv.listen(0,r));fs.mkdirSync(out,{recursive:true});
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const pg=await br.newPage();await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(`http://localhost:${srv.address().port}/index.html`);await new Promise(r=>setTimeout(r,1500));
  await pg.addStyleTag({content:'#coach,#toast,#noteBox,#pinBox{display:none!important}'});
  const minutes=+(opt('minutes')||12),map=opt('map')||'M',seed=+(opt('seed')||11),carve=flag('carve'),files=[],info={};
  for(const biome of['forest','desert','jungle']){
    const r=await pg.evaluate(async(map,biome,seed,minutes,carve)=>{
      const C=await import('/src/config.js'),st=await import('/src/sim/state.js');
      C.MAPS.XL={w:192,name:'XL (test)'};C.MAPS.XXL={w:256,name:'XXL (test)'};
      const A=window.antsim,sim=st.sim;A.setSpeed(0);A.S.map=map;A.S.season='auto';
      Math.random=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(42);
      A.init('balanced',{species:biome==='jungle'?'leafcutter':biome==='desert'?'fire':'harvester',biome,seed});
      if(carve){const W=sim.W,H=sim.H,G=8;   // a few long hand tunnels: down each side and across the middle
        const line=(x0,y0,x1,y1)=>{const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));for(let s=0;s<=n;s++)A.handCarve(Math.round(x0+(x1-x0)*s/n),Math.round(y0+(y1-y0)*s/n),s===0)};
        line(sim.ex,G+12,6,Math.round(H*.55));line(6,Math.round(H*.55),W-7,Math.round(H*.62));line(W-7,Math.round(H*.62),Math.round(W*.6),H-6);line(sim.ex+3,G+6,W-6,Math.round(H*.3))}
      for(let i=0;i<1800*minutes;i++)A.tick(1/30);
      A.setView('U');
      const L=sim.ug.filter(it=>(it.st&1)&&!(it.st&4)),n={};for(const it of L)n[it.k]=(n[it.k]||0)+1;
      const pick=L.find(it=>it.k==='fossil')||L.find(it=>it.k==='grub')||L.find(it=>it.k==='root_mass')||L.find(it=>it.k==='boulder')||L[0];
      return{W:sim.W,H:sim.H,ex:sim.ex,revealed:n,fossils:sim.col.fossils,grubs:sim.col.grubs,ants:sim.ants.length,chambers:sim.CH.filter(h=>h.cells.length>=4).length,focus:pick?[pick.x+2,pick.y+2,pick.k]:null};
    },map,biome,seed,minutes,carve);
    info[biome]=r;
    const views=[['fit',1,r.W/2,r.H/2],['nest',3.2,r.ex,r.H*.45]];if(r.focus)views.push(['find',5,r.focus[0],r.focus[1]]);
    for(const [nm,z,px,py] of views){
      await pg.evaluate(async(z,px,py)=>{const cam=await import('/src/render/camera.js');const c=cam.cams.U;c.z=z;c.px=px;c.py=py;cam.clampCam(c)},z,px,py);
      await new Promise(r=>setTimeout(r,900));
      const f=path.join(out,`ug_${biome}_${map}_${nm}${carve?'_carved':''}.png`);await pg.screenshot({path:f});files.push(f);
    }
  }
  console.log(JSON.stringify({info,files,errors:errs},null,1));
  await br.close();srv.close();
})();
