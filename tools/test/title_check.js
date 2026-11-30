// The title screen (v1.6), in local mode and with the sim in its worker: a first run shows New colony (no Continue);
// the setup founds an XL colony in summer with no rivals or predators from a text seed; a reload offers Continue;
// the Controls sheet's "Title screen" button reopens it; temperatures read in °F. Usage: node title_check.js ../.. [outDir]
const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const root=path.resolve(process.argv[2]||'../..'),out=path.resolve(process.argv[3]||path.join(__dirname,'title_shots'));
fs.mkdirSync(out,{recursive:true});
const T={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p==='/'?'index.html':p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(b)})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const fnv=t=>{let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
(async()=>{await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
  const res={},errs=[];let ok=true;const check=(k,v)=>{res[k]=v;if(!v)ok=false};
  for(const wk of ['0','1']){
    const ctx=br.createBrowserContext?await br.createBrowserContext():await br.createIncognitoBrowserContext();   // empty storage: a first run
    const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(`w${wk}: ${e.message}`));pg.on('console',m=>{if(m.type()==='error')errs.push(`w${wk}: ${m.text()}`)});
    await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const url=`http://localhost:${srv.address().port}/index.html?title=1&worker=${wk}`;
    await pg.goto(url);await wait(2500);
    const vis=s=>pg.evaluate(s=>{const e=document.querySelector(s);return!!e&&!e.hidden&&!!(e.offsetWidth||e.offsetHeight)},s);
    check(`w${wk}.titleShown`,await vis('#titleScr'));
    check(`w${wk}.firstRunNoContinue`,!(await vis('#tsContinue')));
    check(`w${wk}.paused`,await pg.evaluate(()=>document.querySelector('#speedBtn').textContent==='Paused'));
    await pg.screenshot({path:path.join(out,`title_w${wk}.png`)});
    await pg.click('#tsNew');await wait(400);
    check(`w${wk}.setupShown`,await vis('#tsSetup'));
    await pg.screenshot({path:path.join(out,`setup_w${wk}.png`)});
    for(const s of ['#tsMap [data-v="XL"]','#tsSpecies [data-v="fire"]','#tsBiome [data-v="desert"]','#tsPreset [data-v="lush"]','#tsSeason [data-v="Summer"]','#tsRival [data-v="0"]','#tsPred [data-v="0"]'])await pg.click(s);
    await pg.click('#tsName',{clickCount:3});await pg.type('#tsName','Title Test');
    await pg.type('#tsSeed','backyard');
    await pg.evaluate(()=>{const e=document.querySelector('#tsSetup .scroll1');e.scrollTop=e.scrollHeight});await wait(200);
    await pg.screenshot({path:path.join(out,`setup2_w${wk}.png`)});
    await pg.click('#tsStart');await wait(3000);
    check(`w${wk}.titleClosed`,!(await vis('#titleScr')));
    const st=await pg.evaluate(()=>{const A=window.antsim,s=A.state;return{W:s.W,season:s.col.season,seed:s.col.seed,species:s.col.species,biome:s.col.biome,aggr:A.S.aggr,pred:A.S.predators,map:A.S.map,
      speed:document.querySelector('#speedBtn').textContent,slot:A.slot.slotMeta[A.slot.activeSlot],stats:A.statsText}});
    res[`w${wk}.state`]={W:st.W,season:st.season,seed:st.seed,species:st.species,biome:st.biome,aggr:st.aggr,pred:st.pred,map:st.map,speed:st.speed,slot:st.slot&&st.slot.name};
    check(`w${wk}.founded`,st.W===192&&st.map==='XL'&&st.season==='Summer'&&st.seed===fnv('backyard')&&st.species==='fire'&&st.biome==='desert'&&st.aggr===0&&st.pred===false&&st.speed!=='Paused'&&st.slot&&st.slot.name==='Title Test');
    check(`w${wk}.fahrenheit`,/°F/.test(st.stats)&&!/°C/.test(st.stats));
    await pg.screenshot({path:path.join(out,`game_w${wk}.png`)});
    /* a reload offers Continue with the colony's name */
    await pg.goto(url);await wait(3000);
    check(`w${wk}.continueShown`,await vis('#tsContinue')&&/Title Test/.test(await pg.evaluate(()=>document.querySelector('#tsContMeta').textContent)));
    await pg.screenshot({path:path.join(out,`continue_w${wk}.png`)});
    await pg.click('#tsContinue');await wait(500);
    check(`w${wk}.continued`,!(await vis('#titleScr'))&&await pg.evaluate(()=>window.antsim.state.W===192));
    /* back to the title from the Controls sheet */
    await pg.evaluate(()=>document.querySelector('#toTitle').click());await wait(600);
    check(`w${wk}.reopened`,await vis('#titleScr')&&await vis('#tsContinue'));
    await ctx.close();
  }
  res.errors=errs;if(errs.length)ok=false;res.ok=ok;
  console.log(JSON.stringify(res,null,1));
  await br.close();srv.close();process.exit(ok?0:1);
})();
