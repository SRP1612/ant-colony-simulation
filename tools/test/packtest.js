// Checks res-2 packs and multi-part paste. Usage: node packtest.js <folder>
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]);
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'}[path.extname(f)]||'application/octet-stream'});r.end(b)})});
const base=JSON.parse(fs.readFileSync(path.join(root,'assets.json'),'utf8'));
const up=fr=>fr.flatMap(row=>{const r=[...row].map(c=>c+c).join('');return[r,r]});
const res2=JSON.parse(JSON.stringify(base));res2.format='antsim-assets/3';res2.res=2;
for(const s of Object.values(res2.sprites)){s.w*=2;s.h*=2;for(const k of['e','se','frames'])if(s[k])s[k]=s[k].map(up)}
(async()=>{await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const pg=await br.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await pg.goto(`http://localhost:${srv.address().port}/index.html`);await new Promise(r=>setTimeout(r,1500));
  const out={};
  // paste res-2 pack split in two ```json parts through the real dialog
  const {sprites,...rest}=res2;const names=Object.keys(sprites),half=Math.ceil(names.length/2);
  const p1={...rest,sprites:Object.fromEntries(names.slice(0,half).map(n=>[n,sprites[n]]))},p2={sprites:Object.fromEntries(names.slice(half).map(n=>[n,sprites[n]]))};
  const text='Here is part 1:\n```json\n'+JSON.stringify(p1)+'\n```\nand part 2:\n```json\n'+JSON.stringify(p2)+'\n```';
  out.paste=await pg.evaluate(async text=>{document.querySelector('#packTxt').value=text;document.querySelector('#packApply').click();await new Promise(r=>setTimeout(r,300));
    const A=window.antsim;return{errs:document.querySelector('#packErr').textContent,status:document.querySelector('#packStatus').textContent.slice(0,160)}},text);
  out.res=await pg.evaluate(()=>{const S=window.antsim;return null});
  // the original res-1 pack should warn about the three known wrong sizes
  out.res1Warnings=await pg.evaluate(async b=>{document.querySelector('#packTxt').value=JSON.stringify(b);document.querySelector('#packApply').click();await new Promise(r=>setTimeout(r,300));return document.querySelector('#packErr').textContent},base);
  out.errors=errs;console.log(JSON.stringify(out,null,1));await br.close();srv.close()})();
