// Renders a zoomed-in visual inspection sheet of all 30 sprites (e0, e1, e2, se0, se2 for ants;
// all frames for items) on moss, sand, and dark tunnel backgrounds so every pixel can be inspected.
const fs = require('fs');
const path = require('path');
const puppeteer = require(path.resolve(__dirname, '..', 'test', 'node_modules', 'puppeteer-core'));

const root = path.resolve(__dirname, '..', '..');
const packPath = path.join(root, 'assets.v3.json');
const outPath = path.join(__dirname, 'sheet_check.png');
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(p => fs.existsSync(p));

(async () => {
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  const html = `<!doctype html><html><body style="margin:0;background:#1e1610;color:#f4e9d8;font:12px monospace">
  <canvas id="c"></canvas>
  <script>
  const pack = ${JSON.stringify(pack)};
  const S = 5; // 5x zoom per art pixel
  const pad = 10;
  const pal = pack.palette;
  const ants = Object.entries(pack.sprites).filter(([, d]) => d.e);
  const items = Object.entries(pack.sprites).filter(([, d]) => d.frames);
  const bgs = [
    { name: 'moss', col: '#4e6e32' },
    { name: 'tunnel', col: '#382619' },
    { name: 'sand', col: '#cfa770' }
  ];
  const W = 1120;
  let totalH = 24;
  for (const [, d] of ants) totalH += d.h * S + 22;
  totalH += 36;
  // items grid: 5 per row
  const itemRows = Math.ceil(items.length / 5);
  totalH += itemRows * (18 * S + 26) + 20;

  const cv = document.getElementById('c');
  cv.width = W; cv.height = totalH;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1b130d';
  ctx.fillRect(0, 0, W, totalH);

  function drawFrame(rows, ox, oy, scale, rim) {
    const h = rows.length, w = rows[0].length;
    if (rim) {
      ctx.fillStyle = 'rgba(214,176,128,0.62)';
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (rows[y][x] === '.') continue;
        for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
          ctx.fillRect(ox + (x + dx) * scale, oy + (y + dy) * scale, scale, scale);
        }
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x];
        if (ch === '.') continue;
        ctx.fillStyle = pal[ch] || '#ff00ff';
        ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
      }
    }
  }

  let y = 16;
  ctx.font = 'bold 13px monospace';
  for (const [name, d] of ants) {
    ctx.fillStyle = '#f4e9d8';
    ctx.fillText(name + ' (' + d.w + 'x' + d.h + ')', 10, y + 12);
    const cols = [
      ['e0 moss', d.e[0], '#4e6e32', false],
      ['e1 moss', d.e[1], '#4e6e32', false],
      ['e2 moss', d.e[2], '#4e6e32', false],
      ['se0 moss', d.se[0], '#4e6e32', false],
      ['se2 moss', d.se[2], '#4e6e32', false],
      ['e0 tunnel+rim', d.e[0], '#382619', true],
      ['se0 tunnel+rim', d.se[0], '#382619', true],
      ['e0 sand', d.e[0], '#cfa770', false]
    ];
    let x = 180;
    const bw = Math.max(d.w * S + 14, 108);
    const bh = d.h * S + 14;
    for (const [lbl, fr, bg, rim] of cols) {
      if (x + bw > W - 8) break;
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, bw, bh);
      drawFrame(fr, x + Math.floor((bw - d.w * S) / 2), y + 7, S, rim);
      x += bw + 6;
    }
    y += bh + 8;
  }

  y += 14;
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('ITEMS & ENTRANCES (left=moss, mid=tunnel, right=sand; 6x zoom for small items, 4x for entrances)', 10, y);
  y += 14;
  let colIdx = 0;
  let rowH = 0;
  for (const [name, d] of items) {
    const sc = d.w >= 18 ? 3 : 6;
    const cellW = 216;
    const cellH = Math.max(d.h * sc + 26, 78);
    const ox = 10 + colIdx * (cellW + 6);
    ctx.fillStyle = '#2a1d14';
    ctx.fillRect(ox, y, cellW, cellH);
    ctx.fillStyle = '#f4e9d8';
    ctx.fillText(name + ' ' + d.w + 'x' + d.h + (d.frames.length > 1 ? ' (' + d.frames.length + 'f)' : ''), ox + 6, y + 14);
    const sw = 66, sh = cellH - 22;
    const bgs3 = ['#4e6e32', '#382619', '#cfa770'];
    for (let i = 0; i < 3; i++) {
      const bx = ox + 6 + i * (sw + 3);
      const by = y + 18;
      ctx.fillStyle = bgs3[i];
      ctx.fillRect(bx, by, sw, sh);
      const fr = d.frames[i === 2 && d.frames.length > 1 ? 1 : 0];
      drawFrame(fr, bx + Math.floor((sw - d.w * sc) / 2), by + Math.floor((sh - d.h * sc) / 2), sc, false);
    }
    rowH = Math.max(rowH, cellH);
    colIdx++;
    if (colIdx >= 5) { colIdx = 0; y += rowH + 6; rowH = 0; }
  }
  window.__H = y + rowH + 16;
  </script></body></html>`;

  const br = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const pg = await br.newPage();
  await pg.setViewport({ width: 1120, height: 800, deviceScaleFactor: 1 });
  await pg.setContent(html);
  const h = await pg.evaluate(() => {
    const cv = document.getElementById('c');
    return Math.min(cv.height, window.__H || cv.height);
  });
  await pg.setViewport({ width: 1120, height: Math.ceil(h), deviceScaleFactor: 1 });
  await pg.screenshot({ path: outPath, clip: { x: 0, y: 0, width: 1120, height: Math.ceil(h) } });
  await br.close();
  console.log('Saved zoomed inspection sheet:', outPath);
})();
