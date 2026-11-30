// Zoomed before/after screenshots. Usage: node shots.js <folder> <prefix>
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]),pre=process.argv[3]||'x';
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'}[path.extname(f)]||'application/octet-stream'});r.end(b)})});
(async()=>{await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const pg=await br.newPage();await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await pg.goto(`http://localhost:${srv.address().port}/index.html`);await new Promise(r=>setTimeout(r,1500));
  await pg.evaluate(()=>{const A=window.antsim;Math.random=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(42);A.setSpeed(0);A.S.map='S';A.init('balanced',{species:'harvester',biome:'forest'});for(let i=0;i<1800*3;i++)A.tick(1/30)});
  for(const v of['U','S']){await pg.evaluate(v=>{const A=window.antsim;A.setView(v);const s=A.state,c=s.cams[v],q=s.col.queen;const ch=v==='U'?s.CH[1]:null;c.z=4;c.px=v==='U'?ch.cx:s.col.queen&&s.W/2;c.py=v==='U'?ch.cy:Math.round(s.H*.56)},v);
    await new Promise(r=>setTimeout(r,900));await pg.screenshot({path:path.join(__dirname,`${pre}_${v}.png`),clip:{x:0,y:120,width:390,height:420}})}
  await br.close();srv.close()})();
