// Opens the inspector on each kind of ant and prints its rows (checks for NaN). Usage: node insp_check.js ../..
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..');
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':'application/json'});r.end(b)})});
(async()=>{await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});const pg=await br.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto(`http://localhost:${srv.address().port}/index.html`);await new Promise(r=>setTimeout(r,1500));
  const out=await pg.evaluate(()=>{const A=window.antsim,st=()=>A.state,$=q=>document.querySelector(q),openInsp=A.inspect;A.setSpeed(0);A.init('balanced',{species:'fire',biome:'forest'});for(let i=0;i<1800*4;i++)A.tick(1/30);
    let rivals=st().rivals,ants=st().ants;if(!rivals.length)A.launchRaid&&A.launchRaid();for(let i=0;i<600&&!st().rivals.length;i++)A.tick(1/30);rivals=st().rivals;ants=st().ants;
    const pick={rival:rivals[0],worker:ants.find(a=>a.role==='forager'&&a.age>60),callow:ants.find(a=>a.age<45&&a.role!=='queen'),soldier:ants.find(a=>a.caste==='major'),queen:ants.find(a=>a.role==='queen')};
    const r={};for(const[k,a]of Object.entries(pick)){if(!a){r[k]='(none)';continue}openInsp(a);r[k]=$('#inspTitle').textContent+' | '+[...document.querySelectorAll('#inspBody .r')].map(e=>e.children[0].textContent+': '+e.children[1].textContent).join(' · ')}
    return r});
  for(const[k,v]of Object.entries(out))console.log(k.padEnd(8),v);console.log(/NaN/.test(JSON.stringify(out))?'NaN FOUND':'no NaN','errors:',errs);await br.close();srv.close()})();
