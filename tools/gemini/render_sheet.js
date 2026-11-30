// Renders a zoomed-in visual inspection sheet of all 37 v4 sprites (directional walk + idle poses,
// all item/hazard frames, plus a 1:1 phone-size readability strip) on moss, tunnel, and sand backgrounds.
const fs = require('fs');
const path = require('path');
const puppeteer = require(path.resolve(__dirname, '..', 'test', 'node_modules', 'puppeteer-core'));

const root = path.resolve(__dirname, '..', '..');
const packPath = path.join(root, 'assets.json');
const outPath = path.join(__dirname, 'sheet_check.png');
const v4OutPath = path.join(__dirname, 'sheet_v4_focus.png');
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(p => fs.existsSync(p));

async function renderHtmlToPng(br, html, width, targetPath) {
  const pg = await br.newPage();
  await pg.setViewport({ width, height: 900, deviceScaleFactor: 1 });
  await pg.setContent(html);
  const h = await pg.evaluate(() => {
    const cv = document.getElementById('c');
    return Math.min(cv.height, window.__H || cv.height);
  });
  await pg.setViewport({ width, height: Math.ceil(h), deviceScaleFactor: 1 });
  await pg.screenshot({ path: targetPath, clip: { x: 0, y: 0, width, height: Math.ceil(h) } });
  await pg.close();
}

(async () => {
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));

  const drawHelper = `
  const pal = pack.palette;
  function drawFrame(ctx, rows, ox, oy, scale, rim) {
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
  }`;

  // 1) Full inspection sheet of ALL 37 sprites + idle poses
  const fullHtml = `<!doctype html><html><body style="margin:0;background:#1e1610;color:#f4e9d8;font:12px monospace">
  <canvas id="c"></canvas>
  <script>
  const pack = ${JSON.stringify(pack)};
  ${drawHelper}
  const S = 4; // 4x zoom per art pixel so walk + idle + se fit cleanly in one row
  const ants = Object.entries(pack.sprites).filter(([, d]) => d.e);
  const items = Object.entries(pack.sprites).filter(([, d]) => d.frames);
  const W = 1380;
  let totalH = 40;
  for (const [, d] of ants) totalH += d.h * S + 26;
  totalH += 44;
  const itemRows = Math.ceil(items.length / 5);
  totalH += itemRows * (18 * 4 + 34) + 220;

  const cv = document.getElementById('c');
  cv.width = W; cv.height = totalH;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1b130d';
  ctx.fillRect(0, 0, W, totalH);

  let y = 16;
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('DIRECTIONAL SPRITES: e0 | e1 | e2 | idle0 | idle1 | se0 | se2 | idle_se0 | e0 tunnel+rim | se0 tunnel+rim | e0 sand', 10, y);
  y += 14;

  for (const [name, d] of ants) {
    ctx.fillStyle = '#f4e9d8';
    ctx.fillText(name, 10, y + 14);
    ctx.fillStyle = '#b9a68d';
    ctx.fillText(d.w + 'x' + d.h + (d.idle ? ' +idle' : ''), 10, y + 28);
    const cols = [
      ['e0', d.e[0], '#4e6e32', false],
      ['e1', d.e[1] || d.e[0], '#4e6e32', false],
      ['e2', d.e[2] || d.e[0], '#4e6e32', false],
      ['id0', d.idle ? d.idle[0] : null, '#3e5e2c', false],
      ['id1', d.idle ? (d.idle[1] || d.idle[0]) : null, '#3e5e2c', false],
      ['se0', d.se[0], '#4e6e32', false],
      ['se2', d.se[2] || d.se[0], '#4e6e32', false],
      ['id_se', d.idle_se ? d.idle_se[0] : null, '#3e5e2c', false],
      ['e0 rim', d.e[0], '#382619', true],
      ['se0 rim', d.se[0], '#382619', true],
      ['sand', d.e[0], '#cfa770', false]
    ];
    let x = 188;
    const bw = Math.max(d.w * S + 10, 96);
    const bh = d.h * S + 12;
    for (const [lbl, fr, bg, rim] of cols) {
      if (x + bw > W - 8) break;
      ctx.fillStyle = fr ? bg : '#241a13';
      ctx.fillRect(x, y, bw, bh);
      if (fr) drawFrame(ctx, fr, x + Math.floor((bw - d.w * S) / 2), y + 6, S, rim);
      else { ctx.fillStyle = '#5c4b3c'; ctx.fillText('-', x + bw / 2 - 3, y + bh / 2 + 4); }
      x += bw + 5;
    }
    y += bh + 8;
  }

  y += 14;
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('ITEMS, ENTRANCES & HAZARDS (left=moss, mid=tunnel/humus, right=sand; 6x small, 3x 18x18)', 10, y);
  y += 14;
  let colIdx = 0;
  let rowH = 0;
  for (const [name, d] of items) {
    const sc = d.w >= 18 ? 3 : 6;
    const cellW = 264;
    const cellH = Math.max(d.h * sc + 26, 80);
    const ox = 10 + colIdx * (cellW + 8);
    ctx.fillStyle = '#2a1d14';
    ctx.fillRect(ox, y, cellW, cellH);
    ctx.fillStyle = '#f4e9d8';
    ctx.fillText(name + ' ' + d.w + 'x' + d.h + (d.frames.length > 1 ? ' (' + d.frames.length + 'f)' : ''), ox + 6, y + 14);
    const sw = 80, sh = cellH - 22;
    const bgs3 = ['#4e6e32', '#382619', '#cfa770'];
    for (let i = 0; i < 3; i++) {
      const bx = ox + 6 + i * (sw + 4);
      const by = y + 18;
      ctx.fillStyle = bgs3[i];
      ctx.fillRect(bx, by, sw, sh);
      const fr = d.frames[Math.min(i, d.frames.length - 1)];
      drawFrame(ctx, fr, bx + Math.floor((sw - d.w * sc) / 2), by + Math.floor((sh - d.h * sc) / 2), sc, false);
    }
    rowH = Math.max(rowH, cellH);
    colIdx++;
    if (colIdx >= 5) { colIdx = 0; y += rowH + 6; rowH = 0; }
  }
  window.__H = y + rowH + 18;
  </script></body></html>`;

  // 2) Dedicated v4 Focus Sheet (high-zoom new sprites + 4-frame spider gait + 4-frame antlion_pit + web + phone-size strip + species family comparison)
  const v4Html = `<!doctype html><html><body style="margin:0;background:#1e1610;color:#f4e9d8;font:12px monospace">
  <canvas id="c"></canvas>
  <script>
  const pack = ${JSON.stringify(pack)};
  ${drawHelper}
  const W = 1240;
  const H = 1950;
  const cv = document.getElementById('c');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1b130d';
  ctx.fillRect(0, 0, W, H);

  let y = 18;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('V4 NEW SPRITES — HIGH-ZOOM INSPECTION (5x): SPIDER 4-FRAME GAIT + IDLE, SPECIES CASTES, ANTLION PIT (4f), WEB', 12, y);
  y += 14;

  // Spider full 4-frame E + SE + idle
  const sp = pack.sprites.spider;
  const S = 5;
  ctx.fillStyle = '#f4e9d8';
  ctx.fillText('spider (26x26) — e0, e1, e2, e3, idle0, idle1 (top) | se0, se1, se2, se3, idle_se0, tunnel+rim, sand (bottom)', 12, y + 12);
  y += 18;
  const spiderRow1 = [
    ['e0', sp.e[0], '#4e6e32', false],
    ['e1', sp.e[1], '#4e6e32', false],
    ['e2', sp.e[2], '#4e6e32', false],
    ['e3', sp.e[3], '#4e6e32', false],
    ['idle0', sp.idle[0], '#3e5e2c', false],
    ['idle1', sp.idle[1], '#3e5e2c', false],
    ['sand', sp.e[0], '#cfa770', false]
  ];
  const spiderRow2 = [
    ['se0', sp.se[0], '#4e6e32', false],
    ['se1', sp.se[1], '#4e6e32', false],
    ['se2', sp.se[2], '#4e6e32', false],
    ['se3', sp.se[3], '#4e6e32', false],
    ['idle_se0', sp.idle_se[0], '#3e5e2c', false],
    ['rim e0', sp.e[0], '#382619', true],
    ['sand se0', sp.se[0], '#cfa770', false]
  ];
  for (const row of [spiderRow1, spiderRow2]) {
    let x = 12;
    for (const [lbl, fr, bg, rim] of row) {
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, 166, 152);
      drawFrame(ctx, fr, x + 18, y + 16, S, rim);
      ctx.fillStyle = '#f4e9d8';
      ctx.fillText(lbl, x + 6, y + 13);
      x += 172;
    }
    y += 158;
  }

  // Species family match-up (Harvester vs Leafcutter vs Fire: worker + soldier + queen side by side in E & SE)
  y += 10;
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('SPECIES FAMILY COHESION (5x): Worker (18x18) -> Soldier (22x22) -> Queen (30x30) in E & SE', 12, y);
  y += 10;
  const families = [
    ['HARVESTER', 'worker', 'soldier', 'queen', '#4e6e32'],
    ['LEAFCUTTER (Jungle)', 'leafcutter_worker', 'leafcutter_soldier', 'leafcutter_queen', '#2e5d34'],
    ['FIRE ANT (Desert)', 'fire_worker', 'fire_soldier', 'fire_queen', '#cfa770']
  ];
  for (const [label, wk, sd, qn, bg] of families) {
    ctx.fillStyle = '#f4e9d8';
    ctx.fillText(label, 12, y + 16);
    const items6 = [
      [wk + ' e', pack.sprites[wk].e[0], pack.sprites[wk]],
      [wk + ' se', pack.sprites[wk].se[0], pack.sprites[wk]],
      [sd + ' e', pack.sprites[sd].e[0], pack.sprites[sd]],
      [sd + ' se', pack.sprites[sd].se[0], pack.sprites[sd]],
      [qn + ' e', pack.sprites[qn].e[0], pack.sprites[qn]],
      [qn + ' se', pack.sprites[qn].se[0], pack.sprites[qn]]
    ];
    let x = 12;
    const rowY = y + 22;
    const bh = 166;
    for (const [lbl, fr, d] of items6) {
      const bw = Math.max(d.w * S + 24, 154);
      ctx.fillStyle = bg;
      ctx.fillRect(x, rowY, bw, bh);
      drawFrame(ctx, fr, x + Math.floor((bw - d.w * S) / 2), rowY + Math.floor((bh - d.h * S) / 2) + 4, S, false);
      ctx.fillStyle = bg === '#cfa770' ? '#24140a' : '#f4e9d8';
      ctx.fillText(lbl, x + 6, rowY + 13);
      x += bw + 8;
    }
    y += bh + 30;
  }

  // Antlion pit (all 4 frames on sand & moss) + Web (on moss, litter, sand, jungle)
  y += 8;
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('ANTLION PIT (18x18, 4 frames on sand & moss) + SPIDER WEB (18x18 on moss, humus, sand, tunnel)', 12, y);
  y += 12;
  const pit = pack.sprites.antlion_pit;
  const web = pack.sprites.web;
  let x = 12;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#cfa770';
    ctx.fillRect(x, y, 122, 122);
    drawFrame(ctx, pit.frames[i], x + 16, y + 20, 5, false);
    ctx.fillStyle = '#24140a';
    ctx.fillText('pit f' + i + ' (sand)', x + 6, y + 13);
    x += 128;
  }
  ctx.fillStyle = '#4e6e32';
  ctx.fillRect(x, y, 122, 122);
  drawFrame(ctx, pit.frames[0], x + 16, y + 20, 5, false);
  ctx.fillStyle = '#f4e9d8';
  ctx.fillText('pit f0 (moss)', x + 6, y + 13);
  x += 140;

  for (const [lbl, bg] of [['web moss', '#4e6e32'], ['web humus', '#443424'], ['web sand', '#cfa770'], ['web dark', '#2b1e14']]) {
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, 122, 122);
    drawFrame(ctx, web.frames[0], x + 16, y + 20, 5, false);
    ctx.fillStyle = bg === '#cfa770' ? '#24140a' : '#f4e9d8';
    ctx.fillText(lbl, x + 6, y + 13);
    x += 128;
  }
  y += 136;

  // Phone-size readability strip (scale = 2 screen px per art px, i.e., actual phone zoom 1x!)
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('PHONE-SIZE READABILITY CHECK (2px per art pixel = actual default phone scale on moss / sand / jungle)', 12, y);
  y += 10;
  const phoneBgs = [
    ['FOREST MOSS', '#4e6e32'],
    ['DESERT SAND', '#cfa770'],
    ['JUNGLE HUMUS', '#3c2e20']
  ];
  const phoneKeysRow1 = ['spider', 'worker', 'soldier', 'queen', 'leafcutter_worker', 'leafcutter_soldier', 'leafcutter_queen'];
  const phoneKeysRow2 = ['fire_worker', 'fire_soldier', 'fire_queen', 'antlion_pit', 'web', 'entrance', 'entrance_plugged'];
  for (const [lbl, bg] of phoneBgs) {
    ctx.fillStyle = bg;
    ctx.fillRect(12, y, W - 24, 154);
    ctx.fillStyle = bg === '#cfa770' ? '#24140a' : '#f4e9d8';
    ctx.fillText(lbl, 20, y + 15);
    for (const [rIdx, keys] of [[0, phoneKeysRow1], [1, phoneKeysRow2]]) {
      let px = 140;
      const ry = y + 10 + rIdx * 72;
      for (const k of keys) {
        const d = pack.sprites[k];
        const fr = d.e ? d.e[0] : d.frames[0];
        drawFrame(ctx, fr, px, ry + Math.floor((68 - d.h * 2) / 2), 2, false);
        if (d.se) {
          drawFrame(ctx, d.se[0], px + d.w * 2 + 6, ry + Math.floor((68 - d.h * 2) / 2), 2, false);
          px += d.w * 4 + 22;
        } else {
          px += d.w * 2 + 22;
        }
      }
    }
    y += 160;
  }

  window.__H = y + 16;
  </script></body></html>`;

  const br = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  await renderHtmlToPng(br, fullHtml, 1380, outPath);
  await renderHtmlToPng(br, v4Html, 1240, v4OutPath);
  await br.close();
  console.log('Saved inspection sheets:', outPath, 'and', v4OutPath);
})();
