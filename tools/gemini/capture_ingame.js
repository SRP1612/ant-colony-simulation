// Captures live in-game screenshots of assets.v3.json in headless Chrome
// (opens #sheet cleanly for #preview, then closes #sheet and resets scrollTop before capturing live views).
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require(path.resolve(__dirname, '..', 'test', 'node_modules', 'puppeteer-core'));

const root = path.resolve(__dirname, '..', '..');
const packFile = path.join(root, 'assets.v3.json');
const outDir = path.join(__dirname, 'ingame_shots');
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(p => fs.existsSync(p));

const srv = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  const f = path.join(root, p === '/' ? 'index.html' : p);
  fs.readFile(f, (e, b) => {
    if (e) { r.writeHead(404); r.end(); return; }
    // ES modules need a JS content-type or Chrome refuses to run them
    const ext = path.extname(f).toLowerCase();
    r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' }[ext] || 'application/octet-stream' }); r.end(b);
  });
});

(async () => {
  const pack = JSON.parse(fs.readFileSync(packFile, 'utf8'));
  fs.mkdirSync(outDir, { recursive: true });
  await new Promise(r => srv.listen(0, r));
  const br = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const pg = await br.newPage();
  await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await pg.goto(`http://localhost:${srv.address().port}/index.html`);
  await new Promise(r => setTimeout(r, 1200));

  // Load pack via UI
  await pg.evaluate(async p => {
    document.querySelector('#packTxt').value = JSON.stringify(p);
    document.querySelector('#packApply').click();
    await new Promise(r => setTimeout(r, 400));
    document.querySelector('#packDlg').hidden = true;
  }, pack);

  // Capture #preview canvas directly via toDataURL so we don't scroll #stage!
  const prevB64 = await pg.evaluate(() => {
    document.querySelector('#sheet').classList.add('open');
    // trigger drawPreview via handle click or resize
    document.querySelector('#handle').click(); // closes if open -> toggle carefully
    return null;
  });
  const prevUrl = await pg.evaluate(async () => {
    const sh = document.querySelector('#sheet');
    if (!sh.classList.contains('open')) document.querySelector('#handle').click();
    await new Promise(r => setTimeout(r, 450));
    const url = document.querySelector('#preview').toDataURL('image/png');
    document.querySelector('#handle').click();
    await new Promise(r => setTimeout(r, 400));
    document.querySelector('#stage').scrollTop = 0;
    return url;
  });
  fs.writeFileSync(path.join(outDir, 'ingame_preview.png'), Buffer.from(prevUrl.split(',')[1], 'base64'));

  for (const [sp, bi] of [['harvester', 'forest'], ['leafcutter', 'jungle'], ['fire', 'desert']]) {
    await pg.evaluate((sp, bi) => {
      const A = window.antsim;
      A.setSpeed(0);
      A.S.map = 'S';
      A.init('balanced', { species: sp, biome: bi });
      for (let i = 0; i < 1800 * 3; i++) A.tick(1 / 30);
      // ensure bright daytime for clear art inspection
      A.state.col.light = 1;
    }, sp, bi);

    for (const v of ['S', 'U']) {
      await pg.evaluate(v => {
        const A = window.antsim, s = A.state;
        A.setView(v);
        const c = s.cams[v];
        c.z = 4;
        if (v === 'U') {
          const h = s.CH[0]; // Queen chamber (or CH[2] nursery)
          c.px = h.cx; c.py = h.cy;
        } else {
          c.px = s.W / 2; c.py = Math.round(s.H * 0.56);
        }
      }, v);
      await new Promise(r => setTimeout(r, 700));
      await pg.screenshot({
        path: path.join(outDir, `${sp}_${bi}_${v}.png`),
        clip: { x: 0, y: 110, width: 390, height: 460 }
      });
    }
    // Also capture nursery/granary underground for harvester_forest
    if (sp === 'harvester') {
      await pg.evaluate(() => {
        const A = window.antsim, s = A.state, c = s.cams.U;
        c.z = 4.5;
        const h = s.CH[2]; // Nursery
        c.px = h.cx; c.py = h.cy;
      });
      await new Promise(r => setTimeout(r, 500));
      await pg.screenshot({
        path: path.join(outDir, `harvester_forest_U_nursery.png`),
        clip: { x: 0, y: 110, width: 390, height: 460 }
      });
    }
  }

  await br.close();
  srv.close();
  console.log('Saved live in-game shots to:', outDir);
})();
