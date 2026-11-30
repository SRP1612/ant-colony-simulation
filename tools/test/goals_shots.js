// Screenshots of the v1.3 goals/alerts UI at phone size. Usage: node goals_shots.js <folder>
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..');
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':f.endsWith('.html')?'text/html':f.endsWith('.json')?'application/json':f.endsWith('.js')?'text/javascript':f.endsWith('.svg')?'image/svg+xml':'application/octet-stream'});r.end(b)})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const pg=await br.newPage();await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  const shot=n=>pg.screenshot({path:path.join(__dirname,`shot_${n}.png`)});
  await pg.goto(`http://localhost:${srv.address().port}/index.html`);await wait(2200);
  await shot('coach1');                                                     // first run: the coach, step 1
  await pg.evaluate(()=>document.querySelector('#flip').click());await wait(900);await shot('coach2');
  await pg.evaluate(()=>{const A=window.antsim;A.setSpeed(0);for(let i=0;i<1800*4;i++)A.tick(1/30);document.querySelector('#coachSkip').click();document.querySelector('#flip').click()});await wait(800);
  await pg.evaluate(()=>{document.querySelectorAll('#noteBox .ncard').forEach(e=>e.remove());const g=window.antsim.goalsUI;g.raiseAlert('outbreak');g.raiseAlert('plug')});await wait(500);await shot('alert');
  await pg.evaluate(()=>{document.querySelectorAll('#noteBox .ncard').forEach(e=>e.remove());const s=window.antsim.state;s.col.foodIn=0;delete s.col.goals.done.forage;s.col.foodIn=120;for(let i=0;i<40;i++)window.antsim.tick(1/30)});await wait(500);await shot('goalcard');
  await pg.evaluate(()=>{document.querySelectorAll('#noteBox .ncard').forEach(e=>e.remove());window.antsim.goalsUI.openGoals()});await wait(400);await shot('goals');
  await pg.evaluate(()=>{document.querySelector('#goalsClose').click();document.querySelector('#statsBtn').click()});await wait(700);await shot('stats');
  await pg.evaluate(()=>{document.querySelector('#statsBtn').click();document.querySelector('[data-tool="food"]').click()});await wait(400);await shot('toolhint');
  console.log(JSON.stringify({errors:errs}));await br.close();srv.close()})();
