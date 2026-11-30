// Loads an asset pack into the real game (headless Chrome) and prints every problem the game reports,
// plus close-up screenshots of both views so the art can be judged in place.
// Usage (from tools/test, after `npm i` once):  node validate_pack.js <pack.json> [outDir]
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(__dirname,'..','..'),packFile=path.resolve(process.argv[2]||path.join(root,'assets.json')),outDir=path.resolve(process.argv[3]||path.join(__dirname,'pack_shots'));
const CHROME=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>fs.existsSync(p));
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'}[path.extname(f)]||'application/octet-stream'});r.end(b)})});
(async()=>{
  let pack;try{pack=JSON.parse(fs.readFileSync(packFile,'utf8'))}catch(e){console.log('NOT VALID JSON: '+e.message);process.exit(2)}
  fs.mkdirSync(outDir,{recursive:true});await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:CHROME,headless:'new'});const pg=await br.newPage();const pageErrs=[];pg.on('pageerror',e=>pageErrs.push(e.message));
  await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await pg.goto(`http://localhost:${srv.address().port}/index.html`);await new Promise(r=>setTimeout(r,1500));
  const res=await pg.evaluate(async p=>{document.querySelector('#packTxt').value=JSON.stringify(p);document.querySelector('#packApply').click();await new Promise(r=>setTimeout(r,400));
    return{problems:document.querySelector('#packErr').textContent,status:document.querySelector('#packStatus').textContent}},pack);
  console.log('STATUS: '+res.status);console.log(res.problems?res.problems:'PROBLEMS: none');
  // sprite sheet preview canvas from the control sheet
  // the preview lives in the collapsed control sheet: open it for the shot, then close it and undo the scroll the screenshot causes
  const prev=await pg.$('#preview');if(prev){await pg.evaluate(()=>{document.querySelector('#packDlg').hidden=true;document.querySelector('#sheet').classList.add('open')});await new Promise(r=>setTimeout(r,400));
    await prev.screenshot({path:path.join(outDir,'preview.png')});await pg.evaluate(()=>{document.querySelector('#sheet').classList.remove('open');for(const el of[document.querySelector('#stage'),document.querySelector('#sheet'),document.scrollingElement])if(el)el.scrollTop=0})}
  for(const [sp,bi] of [['harvester','forest'],['leafcutter','jungle'],['fire','desert']]){
    await pg.evaluate((sp,bi)=>{const A=window.antsim;document.querySelector('#packDlg').hidden=true;A.setSpeed(0);A.S.map='S';A.init('balanced',{species:sp,biome:bi});for(let i=0;i<1800*3;i++)A.tick(1/30)},sp,bi);
    for(const v of['S','U']){await pg.evaluate(v=>{const A=window.antsim,s=A.state;A.setView(v);const c=s.cams[v];c.z=4;if(v==='U'){const h=s.CH[2];c.px=h.cx;c.py=h.cy}else{c.px=s.W/2;c.py=Math.round(s.H*.56)}},v);
      await new Promise(r=>setTimeout(r,700));await pg.screenshot({path:path.join(outDir,`${sp}_${bi}_${v}.png`),clip:{x:0,y:110,width:390,height:460}})}}
  if(pageErrs.length)console.log('GAME ERRORS: '+pageErrs.join(' | '));
  console.log('SCREENSHOTS: '+outDir);await br.close();srv.close();
})();
