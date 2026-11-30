// Renders visual inspection sheets for the full v5 pack (44 sprites, resolving derive entries),
// the v4 focus sheet, and the new v5 Terrain Props & Derive verification sheet on all 3 biome grounds
// at both zoomed inspection scale and 1:1 phone scale (2 screen px per art pixel).
const fs = require('fs');
const path = require('path');
const puppeteer = require(path.resolve(__dirname, '..', 'test', 'node_modules', 'puppeteer-core'));

const root = path.resolve(__dirname, '..', '..');
const packPath = path.join(root, 'assets.json');
const outPath = path.join(__dirname, 'sheet_check.png');
const v4OutPath = path.join(__dirname, 'sheet_v4_focus.png');
const v5OutPath = path.join(__dirname, 'sheet_v5_props.png');
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(p => fs.existsSync(p));

// Resolve {"derive": base, "remap": {...}} just like index.html's SpriteManager.loadPack
function resolvePack(raw) {
  const sprites = {};
  for (const [key, def] of Object.entries(raw.sprites || {})) {
    if (!def || typeof def !== 'object' || def.derive == null) {
      sprites[key] = def;
      continue;
    }
    const base = raw.sprites[def.derive];
    const rm = def.remap || {};
    const sw = rows => Array.isArray(rows) ? rows.map(r => [...String(r)].map(ch => rm[ch] ?? ch).join('')) : rows;
    const out = { w: base.w, h: base.h, _derivedFrom: def.derive };
    for (const f of ['e', 'se', 'idle', 'idle_se', 'frames']) {
      if (Array.isArray(base[f])) out[f] = base[f].map(sw);
    }
    sprites[key] = out;
  }
  return { ...raw, sprites };
}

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
  const rawPack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  const pack = resolvePack(rawPack);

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
  }
  // Draw noisy biome surface patch matching index.html biome colours (moss/litter blended by subtle cell noise)
  function fillBiomeGround(ctx, x, y, w, h, biomeKey, cellPx) {
    const B = pack.biomes[biomeKey];
    const c1 = B.moss[0], c2 = B.moss[1], l1 = B.litter[0], l2 = B.litter[1];
    for (let cy = 0; cy < h; cy += cellPx) {
      for (let cx = 0; cx < w; cx += cellPx) {
        const gx = Math.floor(cx / cellPx), gy = Math.floor(cy / cellPx);
        const n1 = Math.sin(gx * 0.27 + gy * 0.19) * 0.5 + 0.5;
        const n2 = Math.sin(gx * 0.11 - gy * 0.17 + 1.3) * 0.5 + 0.5;
        const jitter = ((gx * 37 + gy * 73) & 7) - 3;
        const useLitter = biomeKey === 'desert' ? n2 > 0.22 : (biomeKey === 'jungle' ? n2 > 0.45 : n2 > 0.52);
        const a = useLitter ? l1 : c1, b = useLitter ? l2 : c2;
        const r = Math.max(0, Math.min(255, Math.round(a[0] + (b[0] - a[0]) * n1 + jitter)));
        const g = Math.max(0, Math.min(255, Math.round(a[1] + (b[1] - a[1]) * n1 + jitter)));
        const bl = Math.max(0, Math.min(255, Math.round(a[2] + (b[2] - a[2]) * n1 + jitter)));
        ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + bl + ')';
        ctx.fillRect(x + cx, y + cy, Math.min(cellPx, w - cx), Math.min(cellPx, h - cy));
      }
    }
  }`;

  // 1) Full inspection sheet of ALL 44 sprites + idle poses
  const fullHtml = `<!doctype html><html><body style="margin:0;background:#1e1610;color:#f4e9d8;font:12px monospace">
  <canvas id="c"></canvas>
  <script>
  const pack = ${JSON.stringify(pack)};
  ${drawHelper}
  const S = 4;
  const ants = Object.entries(pack.sprites).filter(([, d]) => d.e);
  const items = Object.entries(pack.sprites).filter(([, d]) => d.frames);
  const W = 1380;
  let totalH = 40;
  for (const [, d] of ants) totalH += d.h * S + 26;
  totalH += 44;
  const itemRows = Math.ceil(items.length / 4);
  totalH += itemRows * (18 * 4 + 44) + 260;

  const cv = document.getElementById('c');
  cv.width = W; cv.height = totalH;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1b130d';
  ctx.fillRect(0, 0, W, totalH);

  let y = 16;
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('DIRECTIONAL SPRITES (44 TOTAL IN PACK): e0 | e1 | e2 | idle0 | idle1 | se0 | se2 | idle_se0 | e0 tunnel+rim | se0 tunnel+rim | e0 sand', 10, y);
  y += 14;

  for (const [name, d] of ants) {
    ctx.fillStyle = '#f4e9d8';
    ctx.fillText(name + (d._derivedFrom ? ' *' : ''), 10, y + 14);
    ctx.fillStyle = '#b9a68d';
    ctx.fillText(d.w + 'x' + d.h + (d._derivedFrom ? ' <-' + d._derivedFrom : (d.idle ? ' +idle' : '')), 10, y + 28);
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
  ctx.fillText('ITEMS, ENTRANCES, HAZARDS & TERRAIN PROPS (left=moss, mid=jungle humus, right=desert sand)', 10, y);
  y += 14;
  let colIdx = 0;
  let rowH = 0;
  for (const [name, d] of items) {
    const sc = d.w >= 24 ? 2 : d.w >= 18 ? 3 : d.w >= 12 ? 4 : 6;
    const cellW = 330;
    const cellH = Math.max(d.h * sc + 28, 84);
    const ox = 10 + colIdx * (cellW + 8);
    ctx.fillStyle = '#2a1d14';
    ctx.fillRect(ox, y, cellW, cellH);
    ctx.fillStyle = '#f4e9d8';
    ctx.fillText(name + ' ' + d.w + 'x' + d.h + (d._derivedFrom ? ' <-' + d._derivedFrom : (d.frames.length > 1 ? ' (' + d.frames.length + 'f)' : '')), ox + 6, y + 14);
    const sw = 102, sh = cellH - 22;
    const bgs3 = ['#4e6e32', '#443424', '#cfa770'];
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
    if (colIdx >= 4) { colIdx = 0; y += rowH + 6; rowH = 0; }
  }
  window.__H = y + rowH + 18;
  </script></body></html>`;

  // 2) Dedicated v5 Terrain Props & Derive Verification Sheet
  // Shows all 7 props (all 4 frames each) zoomed on Forest, Desert, Jungle grounds,
  // plus 1:1 phone-scale (2px/art px) biome scenes with ants & food items for scale/readability check,
  // plus derived sprite verification (callow vs worker, rival_entrance vs entrance).
  const v5Html = `<!doctype html><html><body style="margin:0;background:#1e1610;color:#f4e9d8;font:12px monospace">
  <canvas id="c"></canvas>
  <script>
  const pack = ${JSON.stringify(pack)};
  ${drawHelper}
  const W = 1360;
  const H = 2600;
  const cv = document.getElementById('c');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1b130d';
  ctx.fillRect(0, 0, W, H);

  let y = 18;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('V5 TERRAIN PROPS — ZOOMED VARIETY & ALL-BIOME CHECK (Forest Moss/Litter | Desert Sand | Jungle Humus)', 12, y);
  y += 14;

  const PROP_KEYS = ['log', 'stone', 'pebbles', 'twig', 'leaf_litter', 'mushrooms', 'grass_tuft'];
  const BIOME_SWATCHES = [
    ['forest moss', '#4e6e32', '#f4e9d8'],
    ['forest litter', '#745636', '#f4e9d8'],
    ['desert sand', '#cfa770', '#24140a'],
    ['jungle humus', '#443424', '#f4e9d8']
  ];

  for (const key of PROP_KEYS) {
    const sp = pack.sprites[key];
    const sc = sp.w >= 36 ? 4 : sp.w >= 24 ? 5 : sp.w >= 18 ? 5 : 6;
    const bh = Math.max(sp.h * sc + 26, 94);
    const bw = Math.max(sp.w * sc + 16, 114);

    ctx.fillStyle = '#f4e9d8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(key + ' (' + sp.w + 'x' + sp.h + ', 4 frames @ ' + sc + 'x)', 12, y + 14);
    y += 18;

    let x = 12;
    // Columns 0..3: All 4 frames on forest moss (or desert sand for stone)
    const primaryBg = key === 'stone' ? '#cfa770' : '#4e6e32';
    const primaryFg = key === 'stone' ? '#24140a' : '#f4e9d8';
    for (let f = 0; f < sp.frames.length; f++) {
      ctx.fillStyle = primaryBg;
      ctx.fillRect(x, y, bw, bh);
      drawFrame(ctx, sp.frames[f], x + Math.floor((bw - sp.w * sc) / 2), y + 18 + Math.floor((bh - 20 - sp.h * sc) / 2), sc, false);
      ctx.fillStyle = primaryFg;
      ctx.font = '11px monospace';
      ctx.fillText('f' + f, x + 5, y + 12);
      x += bw + 6;
    }

    // Divider
    x += 8;
    // Columns 4..7: Biome comparison strip (frames 0..3 across forest moss, forest litter, desert sand, jungle humus)
    for (let b = 0; b < BIOME_SWATCHES.length; b++) {
      const [blbl, bbg, bfg] = BIOME_SWATCHES[b];
      const fIdx = b % sp.frames.length;
      if (x + bw > W - 8) break;
      ctx.fillStyle = bbg;
      ctx.fillRect(x, y, bw, bh);
      drawFrame(ctx, sp.frames[fIdx], x + Math.floor((bw - sp.w * sc) / 2), y + 18 + Math.floor((bh - 20 - sp.h * sc) / 2), sc, false);
      ctx.fillStyle = bfg;
      ctx.fillText(blbl + ' (f' + fIdx + ')', x + 5, y + 12);
      x += bw + 6;
    }
    y += bh + 10;
  }

  // Section 2: 1:1 PHONE-SCALE BIOME FLOOR MOCKUPS (2 screen px per art pixel = exact default phone scale!)
  // Shows all 7 props (all 4 frames) on realistic blended biome grounds NEXT TO ants and food items!
  y += 12;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('1:1 PHONE-SCALE BIOME READABILITY CHECK (2 screen px / art px) — Props alongside Ants & Food (must NOT read as food/ants!)', 12, y);
  y += 14;

  const mockBiomes = [
    { key: 'forest', label: 'FOREST (moss + litter) — Harvester ants + seeds/berries/leaves vs props', ant: 'worker', sol: 'soldier', foods: ['seed', 'berry', 'leaf', 'meat'] },
    { key: 'desert', label: 'DESERT (sand + olive scrub) — Fire ants + seeds/cactus_fruit vs props', ant: 'fire_worker', sol: 'fire_soldier', foods: ['seed', 'cactus_fruit', 'meat', 'dirt'] },
    { key: 'jungle', label: 'JUNGLE (emerald moss + dark humus) — Leafcutter ants + leaves/berries vs props', ant: 'leafcutter_worker', sol: 'leafcutter_soldier', foods: ['leaf', 'berry', 'fungus_garden', 'meat'] }
  ];

  const P = 2; // 1:1 phone scale (2 screen px per art px)
  for (const bm of mockBiomes) {
    const stripH = 148;
    fillBiomeGround(ctx, 12, y, W - 24, stripH, bm.key, 12);
    // Label bar
    ctx.fillStyle = 'rgba(20,14,10,0.72)';
    ctx.fillRect(12, y, W - 24, 20);
    ctx.fillStyle = '#f4e9d8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(bm.label, 20, y + 14);

    // Row 1 inside strip: all 4 frames of every prop laid out neatly
    let px = 22;
    const row1Y = y + 32;
    for (const pk of PROP_KEYS) {
      const sp = pack.sprites[pk];
      for (let f = 0; f < sp.frames.length; f++) {
        drawFrame(ctx, sp.frames[f], px, row1Y + Math.floor((40 - sp.h * P) / 2), P, false);
        px += sp.w * P + 6;
      }
      px += 12;
    }

    // Row 2 inside strip: natural scattered diorama mixing props + ants (with engine drop shadow) + food items!
    const row2Y = y + 84;
    const diorama = [
      ['log', 0, 30, row2Y + 8],
      ['mushrooms', 0, 104, row2Y + 22],
      ['mushrooms', 2, 134, row2Y + 6],
      ['grass_tuft', 0, 172, row2Y + 14],
      ['grass_tuft', 3, 206, row2Y + 20],
      ['stone', 0, 250, row2Y + 10],
      ['pebbles', 0, 296, row2Y + 24],
      ['leaf_litter', 0, 340, row2Y + 10],
      ['leaf_litter', 1, 390, row2Y + 14],
      ['twig', 0, 444, row2Y + 20],
      ['stone', 1, 514, row2Y + 10],
      ['pebbles', 2, 560, row2Y + 18],
      ['log', 2, 600, row2Y + 10],
      ['grass_tuft', 2, 686, row2Y + 18],
      ['twig', 3, 728, row2Y + 18],
      ['leaf_litter', 2, 792, row2Y + 10],
      ['stone', 3, 844, row2Y + 12],
      ['mushrooms', 1, 896, row2Y + 18],
      ['pebbles', 1, 932, row2Y + 14]
    ];
    for (const [k, f, dx, dy] of diorama) {
      drawFrame(ctx, pack.sprites[k].frames[f], dx, dy, P, false);
    }
    // Reference ants + food on the right side for instant figure-ground comparison
    ctx.fillStyle = 'rgba(20,14,10,0.45)';
    ctx.fillRect(984, row2Y - 4, 346, 56);
    ctx.fillStyle = '#f1c75b';
    ctx.font = '10px monospace';
    ctx.fillText('REF ANTS & FOOD (1:1):', 992, row2Y + 8);
    const antSp = pack.sprites[bm.ant], solSp = pack.sprites[bm.sol];
    drawFrame(ctx, antSp.e[0], 996, row2Y + 14, P, false);
    drawFrame(ctx, antSp.se[0], 1038, row2Y + 14, P, false);
    drawFrame(ctx, solSp.e[0], 1084, row2Y + 10, P, false);
    let fx = 1144;
    for (const fk of bm.foods) {
      const fsp = pack.sprites[fk];
      drawFrame(ctx, fsp.frames[0], fx, row2Y + 22, P, false);
      ctx.fillStyle = '#f4e9d8';
      ctx.fillText(fk.slice(0, 5), fx - 2, row2Y + 46);
      fx += 44;
    }
    y += stripH + 10;
  }

  // Section 3: DERIVED SPRITES VERIFICATION (callow <- worker, rival_entrance <- entrance)
  y += 10;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('DERIVED SPRITES CHECK (5x): callow (derived from worker) & rival_entrance (derived from entrance)', 12, y);
  y += 14;

  const derRows = [
    ['worker (base)', pack.sprites.worker],
    ['callow (derived <- worker)', pack.sprites.callow]
  ];
  for (const [lbl, d] of derRows) {
    let x = 12;
    ctx.fillStyle = '#f4e9d8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(lbl, x, y + 14);
    const cols = [
      ['e0 moss', d.e[0], '#4e6e32', false],
      ['se0 moss', d.se[0], '#4e6e32', false],
      ['idle0', d.idle[0], '#3e5e2c', false],
      ['e0 rim', d.e[0], '#382619', true],
      ['e0 sand', d.e[0], '#cfa770', false],
      ['e0 humus', d.e[0], '#443424', false]
    ];
    x = 220;
    for (const [cl, fr, bg, rim] of cols) {
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, 108, 108);
      drawFrame(ctx, fr, x + 9, y + 14, 5, rim);
      ctx.fillStyle = bg === '#cfa770' ? '#24140a' : '#f4e9d8';
      ctx.fillText(cl, x + 5, y + 12);
      x += 114;
    }
    y += 114;
  }

  // Entrances row
  {
    let x = 12;
    ctx.fillStyle = '#f4e9d8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('entrance vs rival_entrance (derived)', x, y + 14);
    x = 220;
    const entCols = [
      ['entrance moss', pack.sprites.entrance.frames[0], '#4e6e32'],
      ['entrance litter', pack.sprites.entrance.frames[0], '#745636'],
      ['entrance sand', pack.sprites.entrance.frames[0], '#cfa770'],
      ['rival_ent moss', pack.sprites.rival_entrance.frames[0], '#4e6e32'],
      ['rival_ent litter', pack.sprites.rival_entrance.frames[0], '#745636'],
      ['rival_ent humus', pack.sprites.rival_entrance.frames[0], '#443424'],
      ['rival_ent sand', pack.sprites.rival_entrance.frames[0], '#cfa770']
    ];
    for (const [cl, fr, bg] of entCols) {
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, 108, 108);
      drawFrame(ctx, fr, x + 9, y + 14, 5, false);
      ctx.fillStyle = bg === '#cfa770' ? '#24140a' : '#f4e9d8';
      ctx.fillText(cl, x + 5, y + 12);
      x += 114;
    }
    y += 120;
  }

  window.__H = y + 16;
  </script></body></html>`;

  const br = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  await renderHtmlToPng(br, fullHtml, 1380, outPath);
  await renderHtmlToPng(br, v5Html, 1360, v5OutPath);
  await br.close();
  console.log('Saved inspection sheets:', outPath, 'and', v5OutPath);
})();
