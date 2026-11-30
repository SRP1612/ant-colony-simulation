// Phone-size smoke check of the real page: both views draw, and the main controls work.
//   node ui_check.js <folder>          index.html over http (ES modules, as on GitHub Pages)
//   node ui_check.js <folder> --dist   dist/Ant_Colony_Simulation.html over file:// with the network off
// Prints a JSON report; exits 1 on any failure. Screenshots: ui_<mode>_<view>.png next to this file.
const http=require('http'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..'),dist=process.argv.includes('--dist'),mode=dist?'dist':'http';
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);
  fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(b)})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  if(!dist)await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const pg=await br.newPage();const errors=[],requests=[];
  pg.on('pageerror',e=>errors.push(String(e.message||e)));pg.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text())});
  pg.on('request',q=>requests.push(q.url()));
  await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  if(dist)await pg.setOfflineMode(true);
  const url=dist?pathToFileURL(path.join(root,'dist/Ant_Colony_Simulation.html')).href:`http://localhost:${srv.address().port}/index.html`;
  await pg.goto(url,{waitUntil:'load'});await wait(2000);
  const R={mode,url:dist?'file://…/dist/Ant_Colony_Simulation.html':'http://…/index.html',checks:{}};const ok=(k,v,x)=>{R.checks[k]={ok:!!v,...(x||{})}};
  const st=()=>pg.evaluate(()=>{const A=window.antsim,s=A.state;return{view:document.querySelector('#flipTo').textContent.trim()==='Surface'?'U':'S',ants:s.ants.length,simT:s.simT,paused:/paused/i.test(document.querySelector('#speedBtn').textContent),speed:A.S.speed}});
  // a canvas that is not one flat colour
  const drawn=()=>pg.evaluate(()=>{const c=document.querySelector('canvas'),x=document.createElement('canvas');x.width=64;x.height=64;const g=x.getContext('2d');g.drawImage(c,0,0,64,64);
    const d=g.getImageData(0,0,64,64).data,set=new Set();for(let i=0;i<d.length;i+=16)set.add((d[i]>>4)<<8|(d[i+1]>>4)<<4|d[i+2]>>4);return set.size});
  ok('antsim',await pg.evaluate(()=>!!(window.antsim&&window.antsim.state&&window.antsim.state.ants.length)));
  ok('pack',await pg.evaluate(()=>{const t=document.querySelector('#packStatus');return t?/loaded/i.test(t.textContent):true}),{status:await pg.evaluate(()=>(document.querySelector('#packStatus')||{}).textContent||'')});
  const coach=await pg.evaluate(()=>{const c=document.querySelector('#coach');return!!(c&&!c.hidden&&c.offsetParent)});if(coach){await pg.tap('#coachSkip');await wait(400)}R.coachSkipped=coach;
  const s0=await st();await wait(1500);const s1=await st();ok('running',s1.simT>s0.simT,{simT:[s0.simT,s1.simT]});
  for(const v of ['S','U']){
    if((await st()).view!==v)await pg.tap('#flip');await wait(700);
    const s=await st();const colours=await drawn();ok('view_'+v,s.view===v&&colours>8,{colours});
    await pg.screenshot({path:path.join(__dirname,`ui_${mode}_${v}.png`)});
  }
  // the HUD speed menu (pause and 4x), a tool button, the stats sheet: real taps on what a phone user sees
  const btn=sel=>pg.$(sel),hud=()=>pg.evaluate(()=>document.querySelector('#speedBtn').textContent.trim());
  const pick=async v=>{if(await pg.evaluate(()=>document.querySelector("#speedBar").hidden))await pg.tap("#speedBtn");await wait(250);await pg.tap(`#speedBar [data-v="${v}"]`);await wait(300)};
  await pick('4');const sp4=await st(),h4=await hud();await pick('0');const p0=await st(),h0=await hud(),t0=p0.simT;await wait(800);const t1=(await st()).simT;await pick('1');
  ok('speed',sp4.speed===4&&/4/.test(h4),{speed:sp4.speed,hud:h4});ok('pause',(p0.paused||p0.speed===0)&&t1===t0,{hud:h0,simT:[t0,t1]});
  const t=await pg.evaluate(()=>{const b=[...document.querySelectorAll('[data-tool]')].find(b=>b.offsetParent);return b&&b.dataset.tool});
  if(t){await pg.tap(`[data-tool="${t}"]:not([hidden])`);await wait(250);ok('tool',await pg.evaluate(t=>[...document.querySelectorAll(`[data-tool="${t}"]`)].some(b=>b.getAttribute('aria-pressed')==='true'||b.classList.contains('on')),t),{tool:t});await pg.tap(`[data-tool="${t}"]:not([hidden])`)}
  else ok('tool',false,{why:'no visible tool button'});
  if(await btn('#statsBtn')){await pg.tap('#statsBtn');await wait(400);const open=await pg.evaluate(()=>!document.querySelector('#stats').hidden);await pg.tap('#statsBtn');await wait(300);ok('stats',open)}
  if(dist)R.network=requests.filter(u=>!u.startsWith('file:')&&!u.startsWith('data:')&&!u.startsWith('blob:')).map(u=>u.slice(0,80));
  R.errors=errors.filter(e=>!(dist&&/ERR_INTERNET_DISCONNECTED|fonts\.g/.test(e)));
  R.ok=Object.values(R.checks).every(c=>c.ok)&&!R.errors.length;
  console.log(JSON.stringify(R,null,1));await br.close();srv.close();process.exit(R.ok?0:1);
})().catch(e=>{console.error(e);process.exit(1)});
