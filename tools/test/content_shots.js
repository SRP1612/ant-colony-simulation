// v1.3 content screenshots (390x844 @2x, zoomed in): night, dusk, rain, spider, antlion pit, desert noon.
// Usage: node content_shots.js <folder> [outDir]
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..'),out=path.resolve(process.argv[3]||__dirname);
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'}[path.extname(f)]||'application/octet-stream'});r.end(b)})});
(async()=>{await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const errs=[],files=[];
  const scene=async(name,biome,setup)=>{
    const pg=await br.newPage();pg.on('pageerror',e=>errs.push(name+': '+e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(name+': '+m.text())});
    await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await pg.goto(`http://localhost:${srv.address().port}/index.html`);await new Promise(r=>setTimeout(r,1800));
    await pg.evaluate((biome,setup)=>{const A=window.antsim;Math.random=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(7);
      A.setSpeed(0);A.S.map='S';A.S.predators=true;A.init('balanced',{species:'harvester',biome});for(let i=0;i<1800*2;i++)A.tick(1/30);
      const s=A.state,c=s.cams.S;const ex=s.W>>1,ey=Math.round(s.H*.56);
      const until=f=>{for(let i=0;i<7200&&!f();i++)A.tick(1/30)};
      const look=(x,y,z=4)=>{c.z=z;c.px=x;c.py=y};
      ({
        night(){until(()=>s.col.light<.41);look(ex,ey)},
        dusk(){until(()=>Math.abs(s.col.light-.76)<.02&&Math.cos(2*Math.PI*s.simT/240+.3)<0);look(ex,ey)},
        rain(){until(()=>s.col.light>.99);s.col.burst=40;for(let i=0;i<150;i++)A.tick(1/30);s.col.wet=.85;look(ex,ey,3)},
        spider(){until(()=>s.col.light>.99);const sp=A.spawnSpider(ex+7,ey-3);sp.st='stalk';sp.ang=Math.PI*.8;
          const a=s.ants.find(a=>a.L==='S'&&a.caste==='minor')||s.ants[1];a.L='S';a.x=ex+4.5;a.y=ey-2;a.ang=0.3;look(ex+6,ey-2.5,6)},
        pit(){until(()=>s.col.light>.99);const p=A.placePit(true);const a=s.ants.find(a=>a.L==='S'&&a.caste==='minor');if(a){a.x=p.x+1.6;a.y=p.y+.4;a.ang=Math.PI}
          A.spinWeb(p.x-4,p.y+2.5);look(p.x-1,p.y+1,6)},
        noon(){until(()=>s.col.light>.99&&s.col.temp>40);look(ex,ey)}
      })[setup]();
      A.setView('S');
    },biome,name);
    await new Promise(r=>setTimeout(r,900));
    const f=path.join(out,`content_${name}.png`);await pg.screenshot({path:f});files.push(f);await pg.close();
  };
  await scene('night','forest','night');
  await scene('dusk','forest','dusk');
  await scene('rain','jungle','rain');
  await scene('spider','forest','spider');
  await scene('pit','desert','pit');
  await scene('noon','desert','noon');
  console.log(JSON.stringify({files,errors:errs},null,1));await br.close();srv.close()})();
