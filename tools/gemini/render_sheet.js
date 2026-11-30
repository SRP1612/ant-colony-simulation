// Renders visual inspection sheets for the full v7 pack (58 sprites, resolving derive entries):
// - sheet_check.png: all 58 sprites
// - sheet_v5_props.png: v5 surface props (including v6 readability fixes for leaf_litter & rotated log)
// - sheet_v6_underground.png: v6 underground sprites on all 3 biomes' strata (zoomed & 1:1 phone scale)
// - sheet_v7_honeypot.png: v7 honeypot castes, hanging ceiling repletes, rally_flag, sprout & firefly
const fs = require('fs');
const path = require('path');
const puppeteer = require(path.resolve(__dirname, '..', 'test', 'node_modules', 'puppeteer-core'));

const root = path.resolve(__dirname, '..', '..');
const packPath = path.join(root, 'assets.json');
const outPath = path.join(__dirname, 'sheet_check.png');
const v5OutPath = path.join(__dirname, 'sheet_v5_props.png');
const v6OutPath = path.join(__dirname, 'sheet_v6_underground.png');
const v7OutPath = path.join(__dirname, 'sheet_v7_honeypot.png');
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
  function rotateRows90(rows) {
    const h = rows.length, w = rows[0].length;
    const out = [];
    for (let x = 0; x < w; x++) {
      let s = '';
      for (let y = h - 1; y >= 0; y--) s += rows[y][x];
      out.push(s);
    }
    return out;
  }
  function mirrorRows(rows) {
    return rows.map(r => [...r].reverse().join(''));
  }
  function rgbStr(c, mul = 1) {
    return 'rgb(' + Math.round(c[0] * mul) + ',' + Math.round(c[1] * mul) + ',' + Math.round(c[2] * mul) + ')';
  }
  // Draw noisy underground cross-section strata matching terrain.js depth bands (1..4)
  function fillUndergroundStrata(ctx, x, y, w, h, biomeKey, cellPx) {
    const B = pack.biomes[biomeKey];
    for (let cy = 0; cy < h; cy += cellPx) {
      for (let cx = 0; cx < w; cx += cellPx) {
        const gx = Math.floor(cx / cellPx), gy = Math.floor(cy / cellPx);
        const wave = Math.sin(gx * 0.22) * 0.03 + Math.cos(gx * 0.09 + 1.1) * 0.02;
        const d = cy / h + wave;
        const sIdx = d < 0.20 ? 1 : d < 0.45 ? 2 : d < 0.75 ? 3 : 4;
        const base = B.strata[sIdx];
        const v = 0.88 + (Math.sin(gx * 0.7 + gy * 0.9) * 0.5 + 0.5) * 0.14 + (((gx * 41 + gy * 83) & 7) / 7) * 0.07;
        ctx.fillStyle = 'rgb(' +
          Math.min(255, Math.round(base[0] * v)) + ',' +
          Math.min(255, Math.round(base[1] * v)) + ',' +
          Math.min(255, Math.round(base[2] * v)) + ')';
        ctx.fillRect(x + cx, y + cy, Math.min(cellPx, w - cx), Math.min(cellPx, h - cy));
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
  totalH += itemRows * (24 * 4 + 54) + 380;

  const cv = document.getElementById('c');
  cv.width = W; cv.height = totalH;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1b130d';
  ctx.fillRect(0, 0, W, totalH);

  let y = 16;
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('DIRECTIONAL SPRITES (58 TOTAL IN PACK): e0 | e1 | e2 | idle0 | idle1 | se0 | se2 | idle_se0 | e0 tunnel+rim | se0 tunnel+rim | e0 sand', 10, y);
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
    const sc = d.w >= 96 ? 0.5 : d.w >= 24 ? 2 : d.w >= 18 ? 3 : d.w >= 12 ? 4 : 6;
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

  // 3) Dedicated v6 Underground Sprites, Grub-vs-Brood/Food Comparison, and v5 Surface Readability Fix Sheet
  const v6Html = `<!doctype html><html><body style="margin:0;background:#1e1610;color:#f4e9d8;font:12px monospace">
  <canvas id="c"></canvas>
  <script>
  const pack = ${JSON.stringify(pack)};
  ${drawHelper}
  const W = 1420;
  const H = 3100;
  const cv = document.getElementById('c');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1b130d';
  ctx.fillRect(0, 0, W, H);

  let y = 18;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('V6 UNDERGROUND SPRITES — ALL 4 FRAMES ZOOMED + BIOME STRATA READABILITY (Forest | Desert | Jungle)', 12, y);
  y += 14;

  const UNDER_KEYS = ['buried_stone', 'boulder', 'fossil', 'root_mass', 'grub', 'clay'];
  const STRATA_SWATCHES = [
    ['F:topsoil', rgbStr(pack.biomes.forest.strata[1]), '#f4e9d8'],
    ['F:loam',    rgbStr(pack.biomes.forest.strata[2]), '#f4e9d8'],
    ['F:clay',    rgbStr(pack.biomes.forest.strata[3]), '#f4e9d8'],
    ['D:sand',    rgbStr(pack.biomes.desert.strata[1]), '#24140a'],
    ['D:red',     rgbStr(pack.biomes.desert.strata[3]), '#f4e9d8'],
    ['D:deep',    rgbStr(pack.biomes.desert.strata[4]), '#24140a'],
    ['J:humus',   rgbStr(pack.biomes.jungle.strata[1]), '#f4e9d8'],
    ['J:loam',    rgbStr(pack.biomes.jungle.strata[2]), '#f4e9d8'],
    ['J:deep',    rgbStr(pack.biomes.jungle.strata[4]), '#f4e9d8']
  ];

  for (const key of UNDER_KEYS) {
    const sp = pack.sprites[key];
    const sc = sp.w >= 36 ? 3 : sp.w >= 24 ? 4 : sp.w >= 18 ? 5 : 6;
    const bh = Math.max(sp.h * sc + 26, 94);
    const bw = Math.max(sp.w * sc + 16, 108);

    ctx.fillStyle = '#f4e9d8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(key + ' (' + sp.w + 'x' + sp.h + ', 4 frames @ ' + sc + 'x)', 12, y + 14);
    y += 18;

    // Row A: all 4 frames side-by-side on forest loam
    let x = 12;
    const mainBg = rgbStr(pack.biomes.forest.strata[2]);
    for (let f = 0; f < sp.frames.length; f++) {
      ctx.fillStyle = mainBg;
      ctx.fillRect(x, y, bw, bh);
      drawFrame(ctx, sp.frames[f], x + Math.floor((bw - sp.w * sc) / 2), y + 18 + Math.floor((bh - 20 - sp.h * sc) / 2), sc, false);
      ctx.fillStyle = '#f4e9d8';
      ctx.font = '11px monospace';
      ctx.fillText('f' + f, x + 5, y + 12);
      x += bw + 6;
    }

    // Divider + Biome strata test strip
    x += 10;
    const sbw = Math.max(sp.w * Math.min(sc, 4) + 12, 86);
    const ssc = Math.min(sc, 4);
    for (let b = 0; b < STRATA_SWATCHES.length; b++) {
      const [blbl, bbg, bfg] = STRATA_SWATCHES[b];
      if (x + sbw > W - 8) break;
      ctx.fillStyle = bbg;
      ctx.fillRect(x, y, sbw, bh);
      const fr = sp.frames[b % sp.frames.length];
      drawFrame(ctx, fr, x + Math.floor((sbw - sp.w * ssc) / 2), y + 18 + Math.floor((bh - 20 - sp.h * ssc) / 2), ssc, false);
      ctx.fillStyle = bfg;
      ctx.font = '10px monospace';
      ctx.fillText(blbl, x + 4, y + 12);
      x += sbw + 4;
    }
    y += bh + 10;
  }

  // Section 2: GRUB vs BROOD (egg, larva, pupa) & FOOD COMPARISON (Zoomed 6x + 1:1 Phone Scale 2x)
  y += 10;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('GRUB vs BROOD & FOOD COMPARISON — Must read as a tasty beetle grub, NOT larva/pupa brood!', 12, y);
  y += 16;

  const cmpItems = [
    ['grub f0', pack.sprites.grub.frames[0]],
    ['grub f1', pack.sprites.grub.frames[1]],
    ['grub f2', pack.sprites.grub.frames[2]],
    ['grub f3', pack.sprites.grub.frames[3]],
    ['egg',     pack.sprites.egg.frames[0]],
    ['larva f0',pack.sprites.larva.frames[0]],
    ['larva f1',pack.sprites.larva.frames[1]],
    ['pupa',    pack.sprites.pupa.frames[0]],
    ['meat',    pack.sprites.meat.frames[0]],
    ['seed',    pack.sprites.seed.frames[0]],
    ['berry',   pack.sprites.berry.frames[0]],
    ['honeydew',pack.sprites.honeydew.frames[0]]
  ];
  const cmpBgs = [
    ['Forest Loam (6x)', rgbStr(pack.biomes.forest.strata[2]), 6],
    ['Desert Pale Sand (6x)', rgbStr(pack.biomes.desert.strata[4]), 6],
    ['Jungle Humus (6x)', rgbStr(pack.biomes.jungle.strata[1]), 6],
    ['Underground Chamber (6x)', rgbStr(pack.biomes.forest.chamber), 6]
  ];
  for (const [rowLbl, bg, sc] of cmpBgs) {
    ctx.fillStyle = '#f4e9d8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(rowLbl, 12, y + 12);
    let x = 200;
    for (let i = 0; i < cmpItems.length; i++) {
      const [lbl, fr] = cmpItems[i];
      const cellW = 94, cellH = 92;
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, cellW, cellH);
      if (i === 4 || i === 8) {
        ctx.fillStyle = '#f1c75b';
        ctx.fillRect(x - 3, y, 2, cellH);
      }
      const fw = fr[0].length, fh = fr.length;
      drawFrame(ctx, fr, x + Math.floor((cellW - fw * sc) / 2), y + 18 + Math.floor((cellH - 20 - fh * sc) / 2), sc, false);
      ctx.fillStyle = rowLbl.includes('Desert') ? '#24140a' : '#f4e9d8';
      ctx.font = '10px monospace';
      ctx.fillText(lbl, x + 5, y + 12);
      x += cellW + 5;
    }
    y += 98;
  }

  // 1:1 phone-scale grub vs brood & food strip
  {
    const P = 2;
    ctx.fillStyle = '#2a1d14';
    ctx.fillRect(12, y, W - 24, 56);
    ctx.fillStyle = '#f1c75b';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('1:1 PHONE SCALE (2px/art px) — GRUB vs BROOD vs FOOD on Loam / Desert Sand / Jungle Humus / Chamber:', 20, y + 14);
    const stripBgs = [
      rgbStr(pack.biomes.forest.strata[2]),
      rgbStr(pack.biomes.desert.strata[4]),
      rgbStr(pack.biomes.jungle.strata[1]),
      rgbStr(pack.biomes.forest.chamber)
    ];
    let sx = 20;
    for (const bg of stripBgs) {
      ctx.fillStyle = bg;
      ctx.fillRect(sx, y + 20, 330, 30);
      let ix = sx + 8;
      for (const idx of [0, 2, 4, 5, 7, 8, 9, 10]) {
        const [, fr] = cmpItems[idx];
        drawFrame(ctx, fr, ix, y + 20 + Math.floor((30 - fr.length * P) / 2), P, false);
        ix += fr[0].length * P + 12;
      }
      sx += 342;
    }
    y += 68;
  }

  // Section 3: 1:1 PHONE-SCALE UNDERGROUND CROSS-SECTION MOCKUPS (Forest, Desert, Jungle)
  y += 8;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('1:1 PHONE-SCALE UNDERGROUND CROSS-SECTION MOCKUPS (2 screen px / art px) — Strata + Tunnels + Ants + Brood + All 6 v6 Sprites', 12, y);
  y += 14;

  const underBiomes = [
    { key: 'forest', label: 'FOREST UNDERGROUND — topsoil / loam / clay / sand', ant: 'worker' },
    { key: 'desert', label: 'DESERT UNDERGROUND — sand / warm loam / red terracotta / deep sand', ant: 'fire_worker' },
    { key: 'jungle', label: 'JUNGLE UNDERGROUND — dark humus / loam / clay / deep sand', ant: 'leafcutter_worker' }
  ];

  const P = 2; // 2 screen px per art px (1 grid cell = 12 screen px)
  for (const bm of underBiomes) {
    const stripH = 196;
    const bx = 12, bw = W - 24;
    fillUndergroundStrata(ctx, bx, y, bw, stripH, bm.key, 12);
    // Label bar
    ctx.fillStyle = 'rgba(18,12,8,0.78)';
    ctx.fillRect(bx, y, bw, 20);
    ctx.fillStyle = '#f4e9d8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(bm.label, bx + 8, y + 14);

    // Draw a carved cross-section tunnel shaft & two chambers with ambient occlusion rim
    const tunCol = rgbStr(pack.biomes[bm.key].tunnel);
    const chmCol = rgbStr(pack.biomes[bm.key].chamber);
    const aoCol = 'rgba(10,6,2,0.34)';
    // Shaft + horizontal tunnels
    const tunnels = [
      [bx + 660, y + 20, 24, 150],
      [bx + 490, y + 72, 180, 18],
      [bx + 670, y + 114, 190, 18]
    ];
    for (const [tx, ty, tw, th] of tunnels) {
      ctx.fillStyle = aoCol; ctx.fillRect(tx - 6, ty - 6, tw + 12, th + 12);
      ctx.fillStyle = tunCol; ctx.fillRect(tx, ty, tw, th);
    }
    // Nursery chamber (left) & Granary chamber (right)
    const chams = [
      [bx + 430, y + 60, 88, 42],
      [bx + 820, y + 100, 96, 44]
    ];
    for (const [cx, cy, cw, ch] of chams) {
      ctx.fillStyle = aoCol; ctx.fillRect(cx - 6, cy - 6, cw + 12, ch + 12);
      ctx.fillStyle = chmCol; ctx.fillRect(cx, cy, cw, ch);
    }

    // Ants with pale underground rim + brood in Nursery + food in Granary
    const antSp = pack.sprites[bm.ant];
    drawFrame(ctx, antSp.e[0], bx + 448, y + 70, P, true);
    drawFrame(ctx, pack.sprites.egg.frames[0], bx + 480, y + 84, P, false);
    drawFrame(ctx, pack.sprites.larva.frames[0], bx + 496, y + 84, P, false);
    drawFrame(ctx, pack.sprites.pupa.frames[0], bx + 508, y + 80, P, false);
    drawFrame(ctx, antSp.se[0], bx + 658, y + 76, P, true);
    drawFrame(ctx, pack.sprites.seed.frames[0], bx + 840, y + 126, P, false);
    drawFrame(ctx, pack.sprites.meat.frames[0], bx + 862, y + 122, P, false);
    drawFrame(ctx, pack.sprites.berry.frames[0], bx + 888, y + 126, P, false);

    // Place all 6 underground sprites at realistic depths across the cross-section!
    const uDiorama = [
      // Shallow topsoil / upper loam: root_mass & grubs & small buried_stones
      ['root_mass', 0, bx + 40,  y + 24],
      ['root_mass', 1, bx + 130, y + 26],
      ['root_mass', 2, bx + 730, y + 24],
      ['root_mass', 3, bx + 1060, y + 26],
      ['grub', 0, bx + 220, y + 48],
      ['grub', 1, bx + 365, y + 66],
      ['grub', 2, bx + 796, y + 58],
      ['grub', 3, bx + 1140, y + 54],
      // Mid loam / clay: buried_stone, clay lenses (with puddles hints above), fossils
      ['buried_stone', 0, bx + 270, y + 64],
      ['buried_stone', 1, bx + 560, y + 108],
      ['buried_stone', 2, bx + 960, y + 68],
      ['buried_stone', 3, bx + 1220, y + 86],
      ['clay', 0, bx + 80,  y + 98],
      ['clay', 1, bx + 310, y + 112],
      ['clay', 2, bx + 945, y + 124],
      ['clay', 3, bx + 1170, y + 116],
      ['fossil', 0, bx + 190, y + 102],
      ['fossil', 1, bx + 530, y + 148],
      ['fossil', 2, bx + 740, y + 146],
      ['fossil', 3, bx + 1025, y + 142],
      // Deep clay / sand: massive boulders
      ['boulder', 0, bx + 46,  y + 140],
      ['boulder', 1, bx + 290, y + 144],
      ['boulder', 2, bx + 860, y + 144],
      ['boulder', 3, bx + 1220, y + 142]
    ];
    for (const [k, f, dx, dy] of uDiorama) {
      drawFrame(ctx, pack.sprites[k].frames[f], dx, dy, P, false);
    }

    y += stripH + 10;
  }

  // Section 4: V5 SURFACE PROP READABILITY FIXES CHECK
  // A) Logs rotated 0 deg (horizontal) vs 90 deg (vertical) vs mirrored on forest & jungle
  // B) Leaf litter zoomed (4x), 1:1 phone scale (2x), and Medium-map zoomed-out scale (1x) alongside food!
  y += 10;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('V5 READABILITY FIXES — (A) LOG 0deg vs 90deg VERTICAL LIGHTING  &  (B) LEAF LITTER AT 4x / 1:1 (2x) / ZOOMED-OUT (1x)', 12, y);
  y += 16;

  // (A) Logs horizontal vs 90deg rotated vertical
  {
    const boxH = 170;
    ctx.fillStyle = '#4e6e32';
    ctx.fillRect(12, y, 690, boxH);
    ctx.fillStyle = '#443424';
    ctx.fillRect(712, y, 696, boxH);
    ctx.fillStyle = '#f4e9d8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('LOGS ON FOREST MOSS — Horizontal (0deg) vs Vertical (90deg) vs Mirrored @ 3x:', 20, y + 14);
    ctx.fillText('LOGS ON JUNGLE HUMUS — Horizontal (0deg) vs Vertical (90deg) @ 3x:', 720, y + 14);

    let lx = 24;
    for (let f = 0; f < 4; f++) {
      const fr = pack.sprites.log.frames[f];
      const fr90 = rotateRows90(fr);
      drawFrame(ctx, fr, lx, y + 26, 3, false);
      drawFrame(ctx, fr90, lx + 26, y + 86, 2, false);
      ctx.fillStyle = '#f4e9d8';
      ctx.font = '10px monospace';
      ctx.fillText('f' + f + ' 0/90', lx, y + 164);
      lx += 164;
    }
    lx = 724;
    for (let f = 0; f < 4; f++) {
      const fr = pack.sprites.log.frames[f];
      const fr90 = rotateRows90(fr);
      drawFrame(ctx, fr, lx, y + 26, 3, false);
      drawFrame(ctx, fr90, lx + 26, y + 86, 2, false);
      ctx.fillStyle = '#f4e9d8';
      ctx.font = '10px monospace';
      ctx.fillText('f' + f + ' 0/90', lx, y + 164);
      lx += 164;
    }
    y += boxH + 10;
  }

  // (B) Leaf litter readability check across Forest Moss, Forest Litter, Jungle Humus at 4x, 2x (1:1 phone), and 1x (Medium zoomed out)
  {
    const bgs = [
      ['Forest Moss', '#4e6e32'],
      ['Forest Litter', '#745636'],
      ['Jungle Humus', '#443424']
    ];
    let bx = 12;
    const panelW = 456, panelH = 148;
    for (const [lbl, bg] of bgs) {
      ctx.fillStyle = bg;
      ctx.fillRect(bx, y, panelW, panelH);
      ctx.fillStyle = 'rgba(20,14,10,0.68)';
      ctx.fillRect(bx, y, panelW, 18);
      ctx.fillStyle = '#f4e9d8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('LEAF LITTER on ' + lbl + ' — 4x | 1:1 (2x) | Zoom-out (1x) vs Food', bx + 8, y + 13);

      // 4x zoomed row
      for (let f = 0; f < 4; f++) {
        drawFrame(ctx, pack.sprites.leaf_litter.frames[f], bx + 10 + f * 82, y + 24, 4, false);
      }
      // 2x (1:1 phone) row
      for (let f = 0; f < 4; f++) {
        drawFrame(ctx, pack.sprites.leaf_litter.frames[f], bx + 12 + f * 44, y + 104, 2, false);
      }
      // 1x (zoomed out Medium map) row
      for (let f = 0; f < 4; f++) {
        drawFrame(ctx, pack.sprites.leaf_litter.frames[f], bx + 206 + f * 24, y + 114, 1, false);
      }
      // Reference foods at 2x next to them
      const refFoods = ['leaf', 'seed', 'berry', 'meat'];
      for (let i = 0; i < refFoods.length; i++) {
        const sp = pack.sprites[refFoods[i]];
        drawFrame(ctx, sp.frames[0], bx + 324 + i * 30, y + 114, 2, false);
      }
      ctx.fillStyle = '#f1c75b';
      ctx.font = '9px monospace';
      ctx.fillText('1:1 (2x)', bx + 12, y + 144);
      ctx.fillText('Med zoom (1x)', bx + 206, y + 144);
      ctx.fillText('ref food (2x)', bx + 324, y + 144);
      bx += panelW + 14;
    }
    y += panelH + 14;
  }

  window.__H = y + 12;
  </script></body></html>`;

  // 4) Dedicated v7 Honeypot Castes, Ceiling Repletes, Rally Flag, Sprout & Firefly Sheet
  const v7Html = `<!doctype html><html><body style="margin:0;background:#1e1610;color:#f4e9d8;font:12px monospace">
  <canvas id="c"></canvas>
  <script>
  const pack = ${JSON.stringify(pack)};
  ${drawHelper}
  const W = 1380;
  const H = 2200;
  const cv = document.getElementById('c');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1b130d';
  ctx.fillRect(0, 0, W, H);

  let y = 18;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('V7 HONEYPOT ANTS (Myrmecocystus) — 5x ZOOMED GAIT, DIAGONAL PARITY, SYMMETRIC IDLE & BIOME CONTRAST', 12, y);
  y += 14;

  const hpAnts = ['honeypot_worker', 'callow', 'worker', 'honeypot_soldier', 'soldier', 'honeypot_queen', 'queen'];
  for (const name of hpAnts) {
    const d = pack.sprites[name];
    const S = d.w >= 30 ? 4 : 5;
    const bw = d.w * S + 14;
    const bh = d.h * S + 24;
    ctx.fillStyle = name.startsWith('honeypot') ? '#ffd26a' : '#b9a68d';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(name + ' (' + d.w + 'x' + d.h + ')', 12, y + 16);
    const cols = [
      ['e0', d.e[0], '#cfa770', false],
      ['e1', d.e[1], '#cfa770', false],
      ['e2', d.e[2], '#cfa770', false],
      ['se0', d.se[0], '#cfa770', false],
      ['se2', d.se[2], '#cfa770', false],
      ['idle0', d.idle[0], '#4e6e32', false],
      ['idle_se0', d.idle_se[0], '#4e6e32', false],
      ['chamber+rim', d.e[0], '#442d1f', true],
      ['d_cham+rim', d.se[0], '#5c3824', true],
      ['j_humus', d.e[0], '#443424', false]
    ];
    let x = 186;
    for (const [lbl, fr, bg, rim] of cols) {
      if (x + bw > W - 8) break;
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, bw, bh);
      drawFrame(ctx, fr, x + 7, y + 18, S, rim);
      ctx.fillStyle = bg === '#cfa770' ? '#24140a' : '#f4e9d8';
      ctx.font = '10px monospace';
      ctx.fillText(lbl, x + 4, y + 12);
      x += bw + 5;
    }
    y += bh + 6;
  }

  // Section 2: REPLETE (18x18, 4 frames) on Forest (#442d1f), Desert (#5c3824), and Jungle (#322218) chamber ceilings!
  y += 12;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('V7 LIVING HONEYPOT REPLETE (18x18, 4 frames) — Hanging from Forest (#442d1f), Desert (#5c3824) & Jungle (#322218) Chamber Ceilings', 12, y);
  y += 14;

  const chamSpecs = [
    ['Forest Chamber (#442d1f)', '#442d1f', '#7c5a3a'],
    ['Desert Chamber (#5c3824)', '#5c3824', '#ae7046'],
    ['Jungle Chamber (#322218)', '#322218', '#5c422b']
  ];
  {
    let bx = 12;
    for (const [lbl, chBg, roofBg] of chamSpecs) {
      const pw = 444, ph = 196;
      ctx.fillStyle = chBg;
      ctx.fillRect(bx, y, pw, ph);
      // Solid soil ceiling band at top!
      ctx.fillStyle = roofBg;
      ctx.fillRect(bx, y, pw, 36);
      ctx.fillStyle = 'rgba(10,6,2,0.35)';
      ctx.fillRect(bx, y + 36, pw, 6);
      ctx.fillStyle = '#f4e9d8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(lbl + ' — 6x (left) & 1:1 phone 2x (right)', bx + 8, y + 15);

      // 4 frames at 6x hanging right off the ceiling (y + 36)!
      for (let f = 0; f < 4; f++) {
        const rx = bx + 10 + f * 78;
        drawFrame(ctx, pack.sprites.replete.frames[f], rx, y + 36, 4, false);
        ctx.fillStyle = '#f1c75b';
        ctx.font = '10px monospace';
        ctx.fillText('f' + f + ' (4x)', rx + 12, y + 122);
      }
      // 1:1 phone scale (2x) ceiling cluster on the right + honeypot_worker & honeydew below!
      for (let f = 0; f < 4; f++) {
        drawFrame(ctx, pack.sprites.replete.frames[f], bx + 328 + f * 26, y + 36, 2, false);
      }
      drawFrame(ctx, pack.sprites.honeypot_worker.e[0], bx + 334, y + 142, 2, true);
      drawFrame(ctx, pack.sprites.honeypot_queen.e[0], bx + 22, y + 130, 2, true);
      drawFrame(ctx, pack.sprites.honeydew.frames[0], bx + 388, y + 154, 2, false);
      ctx.fillStyle = '#f1c75b';
      ctx.fillText('1:1 phone ceiling cluster + queen/worker', bx + 150, y + 186);
      bx += pw + 12;
    }
    y += 210;
  }

  // Section 3: RALLY_FLAG (12x18, 4 frames), SPROUT (6x8, 2 frames), FIREFLY (6x6, 4 frames)
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#f1c75b';
  ctx.fillText('V7 RALLY_FLAG (12x18, 4f) | SPROUT (6x8, 2f) | FIREFLY (6x6, 4f) — Zoomed 6x-8x & 1:1 Phone Scale (2x)', 12, y);
  y += 14;

  // Rally flag panel
  {
    const bgs = [['Forest Moss', '#4e6e32'], ['Forest Litter', '#745636'], ['Desert Sand', '#cfa770'], ['Jungle Humus', '#443424']];
    let bx = 12;
    for (const [lbl, bg] of bgs) {
      const pw = 330, ph = 156;
      ctx.fillStyle = bg;
      ctx.fillRect(bx, y, pw, ph);
      ctx.fillStyle = 'rgba(20,14,10,0.68)';
      ctx.fillRect(bx, y, pw, 18);
      ctx.fillStyle = '#f4e9d8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('rally_flag on ' + lbl, bx + 6, y + 13);
      for (let f = 0; f < 4; f++) {
        drawFrame(ctx, pack.sprites.rally_flag.frames[f], bx + 10 + f * 64, y + 26, 5, false);
      }
      // 1:1 phone scale (2x) next to soldier on right
      drawFrame(ctx, pack.sprites.rally_flag.frames[0], bx + 272, y + 40, 2, false);
      drawFrame(ctx, pack.sprites.honeypot_soldier.e[0], bx + 268, y + 88, 2, false);
      bx += pw + 12;
    }
    y += 170;
  }

  // Sprout & Firefly side-by-side panels
  {
    // Left half: sprout (6x8, 2f) in Forest/Desert/Jungle granary chambers vs seed & pupa
    const pw = 668, ph = 156;
    ctx.fillStyle = '#442d1f';
    ctx.fillRect(12, y, pw, ph);
    ctx.fillStyle = 'rgba(20,14,10,0.72)';
    ctx.fillRect(12, y, pw, 18);
    ctx.fillStyle = '#f4e9d8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('sprout (6x8, 2f) in Damp Granary (#442d1f / #5c3824 / #322218) @ 8x & 1:1 (2x) vs seed & pupa', 20, y + 13);
    ctx.fillStyle = '#5c3824'; ctx.fillRect(235, y + 18, 215, ph - 18);
    ctx.fillStyle = '#322218'; ctx.fillRect(450, y + 18, 230, ph - 18);
    for (let b = 0; b < 3; b++) {
      const ox = 26 + b * 218;
      drawFrame(ctx, pack.sprites.sprout.frames[0], ox, y + 32, 8, false);
      drawFrame(ctx, pack.sprites.sprout.frames[1], ox + 60, y + 32, 8, false);
      // 1:1 scale (2x) comparison
      drawFrame(ctx, pack.sprites.sprout.frames[0], ox + 126, y + 54, 2, false);
      drawFrame(ctx, pack.sprites.sprout.frames[1], ox + 144, y + 54, 2, false);
      drawFrame(ctx, pack.sprites.seed.frames[0], ox + 166, y + 58, 2, false);
      drawFrame(ctx, pack.sprites.pupa.frames[0], ox + 184, y + 54, 2, false);
      ctx.fillStyle = '#f1c75b';
      ctx.font = '10px monospace';
      ctx.fillText('f0   f1 (8x)  | 1:1 vs seed/pupa', ox, y + 144);
    }

    // Right half: firefly (6x6, 4f) on nocturnal sky & dusk moss @ 8x & 1:1 (2x)
    const fx = 696;
    ctx.fillStyle = '#141a24';
    ctx.fillRect(fx, y, pw, ph);
    ctx.fillStyle = '#1e2c1a';
    ctx.fillRect(fx + 340, y + 18, pw - 340, ph - 18);
    ctx.fillStyle = 'rgba(10,12,18,0.78)';
    ctx.fillRect(fx, y, pw, 18);
    ctx.fillStyle = '#f4e9d8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('firefly (6x6, 4f: dim -> bright -> peak -> soft) on Night Sky & Dusk Moss @ 8x & 1:1 (2x)', fx + 8, y + 13);
    for (let f = 0; f < 4; f++) {
      drawFrame(ctx, pack.sprites.firefly.frames[f], fx + 18 + f * 66, y + 40, 8, false);
      ctx.fillStyle = '#f1c75b';
      ctx.font = '10px monospace';
      ctx.fillText('f' + f, fx + 34 + f * 66, y + 106);
      drawFrame(ctx, pack.sprites.firefly.frames[f], fx + 292, y + 34 + f * 26, 2, false);
    }
    for (let f = 0; f < 4; f++) {
      drawFrame(ctx, pack.sprites.firefly.frames[f], fx + 356 + f * 66, y + 40, 8, false);
      drawFrame(ctx, pack.sprites.firefly.frames[f], fx + 630, y + 34 + f * 26, 2, false);
    }
    y += ph + 16;
  }

  window.__H = y + 12;
  </script></body></html>`;

  const br = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  await renderHtmlToPng(br, fullHtml, 1380, outPath);
  await renderHtmlToPng(br, v5Html, 1360, v5OutPath);
  await renderHtmlToPng(br, v6Html, 1420, v6OutPath);
  await renderHtmlToPng(br, v7Html, 1380, v7OutPath);
  await br.close();
  console.log('Saved inspection sheets:', outPath, v5OutPath, v6OutPath, 'and', v7OutPath);
})();
