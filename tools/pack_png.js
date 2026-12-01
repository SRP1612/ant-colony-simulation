// Pure-Node PNG sprite-sheet compiler for Ant Colony Simulation asset packs.
// Converts any antsim-assets/1..3 (or pixel-map v4) JSON pack into a compact
// antsim-assets/4 pack backed by a single shelf-packed base64 RGBA PNG sheet.
// Zero external dependencies (uses Node built-ins fs, path, zlib).
//
// CLI usage:
//   node tools/pack_png.js <in.json> [out.json] [--sheet-png out.png]
//
// Programmatic usage:
//   const { compilePackToPng, compilePackToPngDetailed, encodePng } = require('./pack_png.js');

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// -------------------- Pure-Node RGBA PNG Encoder --------------------

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function encodeRgbaRaw(width, height, rgba) {
  const stride = width * 4;
  const bpp = 4;

  // Filter 0 (None): often compresses significantly better for crisp pixel art
  const f0 = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const outOff = y * (stride + 1);
    f0[outOff] = 0;
    f0.set(rgba.subarray(y * stride, (y + 1) * stride), outOff + 1);
  }
  const idat0 = zlib.deflateSync(f0, { level: 9 });

  // Adaptive per-scanline filtering (None/Sub/Up/Avg/Paeth): better for gradients/smooth art
  const filtered = Buffer.alloc((stride + 1) * height);
  const candidates = [
    new Uint8Array(stride),
    new Uint8Array(stride),
    new Uint8Array(stride),
    new Uint8Array(stride),
    new Uint8Array(stride)
  ];
  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    let bestType = 0;
    let bestScore = Infinity;
    for (let t = 0; t < 5; t++) {
      const dst = candidates[t];
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const raw = rgba[rowOff + x];
        const a = x >= bpp ? rgba[rowOff + x - bpp] : 0;
        const b = y > 0 ? rgba[prevOff + x] : 0;
        const c = (y > 0 && x >= bpp) ? rgba[prevOff + x - bpp] : 0;
        let v;
        if (t === 0) v = raw;
        else if (t === 1) v = (raw - a) & 0xff;
        else if (t === 2) v = (raw - b) & 0xff;
        else if (t === 3) v = (raw - ((a + b) >> 1)) & 0xff;
        else v = (raw - paethPredictor(a, b, c)) & 0xff;
        dst[x] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) {
        bestScore = score;
        bestType = t;
      }
    }
    const outOff = y * (stride + 1);
    filtered[outOff] = bestType;
    filtered.set(candidates[bestType], outOff + 1);
  }
  const idatAdaptive = zlib.deflateSync(filtered, { level: 9 });
  const idat = idat0.length <= idatAdaptive.length ? idat0 : idatAdaptive;

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function encodeIndexedPng(width, height, rgba) {
  const colorToIdx = new Map();
  const colors = [];
  const totalPx = width * height;
  const indices = new Uint8Array(totalPx);

  for (let i = 0; i < totalPx; i++) {
    const o = i * 4;
    const key = ((rgba[o] << 24) | (rgba[o + 1] << 16) | (rgba[o + 2] << 8) | rgba[o + 3]) >>> 0;
    let idx = colorToIdx.get(key);
    if (idx === undefined) {
      if (colors.length >= 256) return null;
      idx = colors.length;
      colorToIdx.set(key, idx);
      colors.push([rgba[o], rgba[o + 1], rgba[o + 2], rgba[o + 3]]);
    }
    indices[i] = idx;
  }

  // Reorder palette so translucent/transparent colors come first (minimizes tRNS chunk)
  const order = colors.map((c, i) => ({ c, i }));
  order.sort((a, b) => (a.c[3] - b.c[3]) || (a.i - b.i));
  const remap = new Uint8Array(colors.length);
  const plte = Buffer.alloc(colors.length * 3);
  let trnsLen = 0;
  for (let ni = 0; ni < order.length; ni++) {
    remap[order[ni].i] = ni;
    const [r, g, b, a] = order[ni].c;
    plte[ni * 3] = r;
    plte[ni * 3 + 1] = g;
    plte[ni * 3 + 2] = b;
    if (a < 255) trnsLen = ni + 1;
  }

  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    const outOff = y * (width + 1);
    raw[outOff] = 0; // filter None
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      raw[outOff + 1 + x] = remap[indices[rowOff + x]];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // color type: indexed-color (PLTE + optional tRNS)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const chunks = [PNG_SIG, makeChunk('IHDR', ihdr), makeChunk('PLTE', plte)];
  if (trnsLen > 0) {
    const trns = Buffer.alloc(trnsLen);
    for (let ni = 0; ni < trnsLen; ni++) trns[ni] = order[ni].c[3];
    chunks.push(makeChunk('tRNS', trns));
  }
  chunks.push(makeChunk('IDAT', zlib.deflateSync(raw, { level: 9 })));
  chunks.push(makeChunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(chunks);
}

/**
 * Encodes an RGBA Uint8Array/Buffer (width * height * 4 bytes) into a valid lossless PNG Buffer.
 * Uses indexed PLTE+tRNS PNG when <=256 unique RGBA colors yield a smaller file, otherwise truecolor RGBA.
 */
function encodePng(width, height, rgba) {
  if (!(Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0)) {
    throw new Error(`encodePng: invalid dimensions ${width}x${height}`);
  }
  const stride = width * 4;
  if (!rgba || rgba.length !== stride * height) {
    throw new Error(`encodePng: expected ${stride * height} RGBA bytes, got ${rgba ? rgba.length : 0}`);
  }
  const indexed = encodeIndexedPng(width, height, rgba);
  if (indexed) return indexed;
  return encodeRgbaRaw(width, height, rgba);
}

// -------------------- Palette & Pixel-Map Helpers --------------------

function parseHexRgba(hex) {
  let h = String(hex || '').trim().replace(/^#/, '');
  if (h.length === 3) {
    h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2] + 'ff';
  } else if (h.length === 6) {
    h += 'ff';
  } else if (h.length !== 8) {
    throw new Error(`Invalid hex color: "${hex}"`);
  }
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
    parseInt(h.slice(6, 8), 16)
  ];
}

function splitTokens(row, palWidth) {
  const chars = [...String(row)];
  if (palWidth === 1) return chars;
  const out = [];
  for (let i = 0; i < chars.length; i += palWidth) {
    out.push(chars.slice(i, i + palWidth).join(''));
  }
  return out;
}

function remapFrame(rows, rm, palWidth) {
  if (!Array.isArray(rows)) return rows;
  return rows.map(r => splitTokens(r, palWidth).map(tok => rm[tok] ?? tok).join(''));
}

function expandSprites(rawSprites, palWidth) {
  const expanded = {};
  for (const [key, def] of Object.entries(rawSprites || {})) {
    if (!def || typeof def !== 'object' || def.derive == null) {
      expanded[key] = def;
      continue;
    }
    const base = rawSprites[def.derive];
    if (!base || typeof base !== 'object' || base.derive != null) {
      throw new Error(`sprites.${key}: derive "${def.derive}" must name a non-derived sprite in this pack`);
    }
    const rm = def.remap && typeof def.remap === 'object' ? def.remap : {};
    const out = { w: base.w, h: base.h };
    if (def.rotate != null) out.rotate = def.rotate;
    else if (base.rotate != null) out.rotate = base.rotate;
    for (const fam of ['e', 'se', 'idle', 'idle_se', 'frames']) {
      if (Array.isArray(base[fam])) {
        out[fam] = base[fam].map(fr => remapFrame(fr, rm, palWidth));
      }
    }
    if (Array.isArray(base.dirs)) {
      out.dirs = base.dirs.map(dirFrames =>
        Array.isArray(dirFrames) ? dirFrames.map(fr => remapFrame(fr, rm, palWidth)) : dirFrames
      );
    }
    expanded[key] = out;
  }
  return expanded;
}

function rasterizeFrame(rows, w, h, palRgba, palWidth, where) {
  if (!Array.isArray(rows)) {
    throw new Error(`${where}: expected array of ${h} row strings`);
  }
  const rgba = new Uint8Array(w * h * 4);
  const dotTok = '.'.repeat(palWidth);
  const spcTok = ' '.repeat(palWidth);
  const rowCount = Math.min(rows.length, h);
  for (let y = 0; y < rowCount; y++) {
    const toks = splitTokens(rows[y], palWidth);
    const colCount = Math.min(toks.length, w);
    for (let x = 0; x < colCount; x++) {
      const tok = toks[x];
      if (tok === dotTok || tok === spcTok) continue;
      const c = palRgba[tok];
      if (!c) {
        throw new Error(`${where} row ${y + 1}: unknown palette token "${tok}"`);
      }
      const off = (y * w + x) * 4;
      rgba[off] = c[0];
      rgba[off + 1] = c[1];
      rgba[off + 2] = c[2];
      rgba[off + 3] = c[3];
    }
  }
  return rgba;
}

// -------------------- Shelf Packing (FFDH) --------------------

function packShelves(items, maxWidth, pad) {
  const shelves = [];
  const placements = new Array(items.length);
  let curY = 0;
  let usedW = 0;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    let bestShelf = null;
    let bestWaste = Infinity;

    for (const sh of shelves) {
      if (it.h <= sh.h && sh.x + it.w <= maxWidth) {
        const waste = sh.h - it.h;
        if (waste < bestWaste) {
          bestWaste = waste;
          bestShelf = sh;
          if (waste === 0) break;
        }
      }
    }

    if (!bestShelf) {
      bestShelf = { y: curY, h: it.h, x: 0 };
      shelves.push(bestShelf);
      curY += it.h + pad;
    }

    const sx = bestShelf.x;
    const sy = bestShelf.y;
    placements[i] = [sx, sy];
    bestShelf.x += it.w + pad;
    if (sx + it.w > usedW) usedW = sx + it.w;
  }

  const usedH = curY > 0 ? curY - pad : 1;
  return { width: Math.max(1, usedW), height: Math.max(1, usedH), placements };
}

function packOptimal(items, pad = 1) {
  if (!items.length) return { width: 1, height: 1, placements: [] };

  // Sort by height descending, then width descending, keeping original index
  const indexed = items.map((it, idx) => ({ ...it, idx }));
  indexed.sort((a, b) => (b.h - a.h) || (b.w - a.w));

  let maxItemW = 1;
  let totalArea = 0;
  for (const it of indexed) {
    if (it.w > maxItemW) maxItemW = it.w;
    totalArea += (it.w + pad) * (it.h + pad);
  }
  const sqrtA = Math.ceil(Math.sqrt(totalArea));
  const candidateSet = new Set([
    maxItemW,
    Math.max(maxItemW, Math.ceil(sqrtA * 0.85)),
    Math.max(maxItemW, sqrtA),
    Math.max(maxItemW, Math.ceil(sqrtA * 1.15)),
    Math.max(maxItemW, Math.ceil(sqrtA * 1.35)),
    Math.max(maxItemW, Math.ceil(sqrtA * 1.6))
  ]);
  for (const w of [128, 192, 256, 320, 384, 512, 640, 768, 1024, 1536, 2048]) {
    if (w >= maxItemW) candidateSet.add(w);
  }

  let best = null;
  for (const cw of candidateSet) {
    const res = packShelves(indexed, cw, pad);
    const area = res.width * res.height;
    if (
      !best ||
      area < best.area ||
      (area === best.area && Math.max(res.width, res.height) < Math.max(best.width, best.height))
    ) {
      best = { ...res, area };
    }
  }

  // Map placements back to original item indices
  const finalPlacements = new Array(items.length);
  for (let i = 0; i < indexed.length; i++) {
    finalPlacements[indexed[i].idx] = best.placements[i];
  }
  return { width: best.width, height: best.height, placements: finalPlacements };
}

// -------------------- Main Compiler --------------------

/**
 * Compiles an antsim-assets/1..3 (or pixel-map v4) pack object into an antsim-assets/4
 * pack with a single shelf-packed base64 PNG sprite sheet, returning detailed stats.
 */
function compilePackToPngDetailed(pack) {
  if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
    throw new Error('compilePackToPng: input must be a JSON object');
  }
  const palWidth = pack.palWidth === 2 ? 2 : 1;
  const palRgba = {};
  const dotTok = '.'.repeat(palWidth);
  const spcTok = ' '.repeat(palWidth);
  for (const [k, v] of Object.entries(pack.palette || {})) {
    if (k === dotTok || k === spcTok) continue;
    palRgba[k] = parseHexRgba(v);
  }

  const expanded = expandSprites(pack.sprites || {}, palWidth);

  // Deduplicate unique frames by pixel content + dimensions
  const uniqueFrames = [];
  const frameIndexByKey = new Map();
  let totalFrames = 0;

  function registerFrame(rows, w, h, where) {
    totalFrames++;
    const rgba = rasterizeFrame(rows, w, h, palRgba, palWidth, where);
    const key = `${w}x${h}:${Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength).toString('base64')}`;
    let idx = frameIndexByKey.get(key);
    if (idx === undefined) {
      idx = uniqueFrames.length;
      frameIndexByKey.set(key, idx);
      uniqueFrames.push({ w, h, rgba });
    }
    return idx;
  }

  // First pass: rasterize every frame and record its unique index
  const spriteRefs = {};
  for (const [name, def] of Object.entries(expanded)) {
    if (!def || typeof def !== 'object') continue;
    if (def.sheet != null) {
      throw new Error(`sprites.${name}: already uses sheet "${def.sheet}"; compilePackToPng expects pixel-map sprites`);
    }
    const w = def.w | 0;
    const h = def.h | 0;
    if (!(w > 0 && h > 0)) {
      throw new Error(`sprites.${name}: invalid dimensions ${def.w}x${def.h}`);
    }
    const entry = { w, h };
    if (def.rotate != null) entry.rotate = def.rotate;
    for (const fam of ['e', 'se', 'idle', 'idle_se', 'frames']) {
      if (Array.isArray(def[fam])) {
        entry[fam] = def[fam].map((fr, i) => registerFrame(fr, w, h, `${name}.${fam}[${i}]`));
      }
    }
    if (Array.isArray(def.dirs)) {
      entry.dirs = def.dirs.map((dirFrames, d) =>
        Array.isArray(dirFrames)
          ? dirFrames.map((fr, i) => registerFrame(fr, w, h, `${name}.dirs[${d}][${i}]`))
          : []
      );
    }
    spriteRefs[name] = entry;
  }

  // Pack all unique frames onto a single RGBA sheet (1px transparent gutter)
  const packed = packOptimal(uniqueFrames, 1);
  const sheetRgba = new Uint8Array(packed.width * packed.height * 4);

  for (let i = 0; i < uniqueFrames.length; i++) {
    const fr = uniqueFrames[i];
    const [sx, sy] = packed.placements[i];
    for (let y = 0; y < fr.h; y++) {
      const srcOff = y * fr.w * 4;
      const dstOff = ((sy + y) * packed.width + sx) * 4;
      sheetRgba.set(fr.rgba.subarray(srcOff, srcOff + fr.w * 4), dstOff);
    }
  }

  const png = encodePng(packed.width, packed.height, sheetRgba);
  const style = pack.style === 'smooth' ? 'smooth' : 'pixel';
  const sheetName = 'main';

  // Second pass: replace unique frame indices with [sx, sy] coords
  const outSprites = {};
  for (const [name, entry] of Object.entries(spriteRefs)) {
    const out = { w: entry.w, h: entry.h, sheet: sheetName };
    if (entry.rotate != null) out.rotate = entry.rotate;
    for (const fam of ['e', 'se', 'idle', 'idle_se', 'frames']) {
      if (entry[fam]) out[fam] = entry[fam].map(idx => packed.placements[idx]);
    }
    if (entry.dirs) {
      out.dirs = entry.dirs.map(dirIdxList => dirIdxList.map(idx => packed.placements[idx]));
    }
    outSprites[name] = out;
  }

  const outPack = {
    format: 'antsim-assets/4',
    res: pack.res == null ? 1 : pack.res,
    style,
    sheets: {
      [sheetName]: {
        src: 'data:image/png;base64,' + png.toString('base64'),
        smooth: style === 'smooth'
      }
    },
    sprites: outSprites
  };

  for (const k of ['tiles', 'biomes', 'sounds', 'ambience']) {
    if (pack[k] !== undefined) outPack[k] = pack[k];
  }

  return {
    pack: outPack,
    png,
    width: packed.width,
    height: packed.height,
    spriteCount: Object.keys(outSprites).length,
    totalFrames,
    uniqueFrames: uniqueFrames.length
  };
}

/**
 * Compiles an antsim-assets/1..3 pack into an antsim-assets/4 PNG-sheet pack object.
 */
function compilePackToPng(pack) {
  return compilePackToPngDetailed(pack).pack;
}

module.exports = { compilePackToPng, compilePackToPngDetailed, encodePng };

// -------------------- CLI Entry Point --------------------

if (require.main === module) {
  const args = process.argv.slice(2);
  let inFile = null;
  let outFile = null;
  let sheetPngFile = null;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--sheet-png') {
      sheetPngFile = args[++i];
      if (!sheetPngFile) {
        console.error('Error: --sheet-png requires a file path');
        process.exit(1);
      }
    } else if (a === '-h' || a === '--help') {
      console.log('Usage: node tools/pack_png.js <in.json> [out.json] [--sheet-png out.png]');
      process.exit(0);
    } else if (!inFile) {
      inFile = a;
    } else if (!outFile) {
      outFile = a;
    } else {
      console.error(`Unexpected argument: ${a}`);
      process.exit(1);
    }
  }

  if (!inFile) {
    console.error('Usage: node tools/pack_png.js <in.json> [out.json] [--sheet-png out.png]');
    process.exit(1);
  }

  const inRaw = fs.readFileSync(inFile, 'utf8');
  const inBytes = Buffer.byteLength(inRaw, 'utf8');
  const inPack = JSON.parse(inRaw);
  const inMinBytes = Buffer.byteLength(JSON.stringify(inPack), 'utf8');

  const result = compilePackToPngDetailed(inPack);
  const outJson = JSON.stringify(result.pack);
  const outBytes = Buffer.byteLength(outJson, 'utf8');

  if (outFile) {
    fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
    fs.writeFileSync(outFile, outJson, 'utf8');
  }
  if (sheetPngFile) {
    fs.mkdirSync(path.dirname(path.resolve(sheetPngFile)), { recursive: true });
    fs.writeFileSync(sheetPngFile, result.png);
  }

  const pctFile = ((1 - outBytes / inBytes) * 100).toFixed(1);
  const pctMin = ((1 - outBytes / inMinBytes) * 100).toFixed(1);
  console.log(`pack_png: ${result.spriteCount} sprites, ${result.totalFrames} frames (${result.uniqueFrames} unique)`);
  console.log(`PNG sheet: ${result.width}x${result.height} (${(result.png.length / 1024).toFixed(1)} KB raw PNG)`);
  console.log(
    `Size: ${(inBytes / 1024).toFixed(1)} KB raw / ${(inMinBytes / 1024).toFixed(1)} KB minified -> ` +
    `${(outBytes / 1024).toFixed(1)} KB v4 PNG pack (-${pctFile}% vs raw, -${pctMin}% vs minified)`
  );
  if (outFile) console.log(`Wrote JSON: ${outFile}`);
  if (sheetPngFile) console.log(`Wrote PNG:  ${sheetPngFile}`);
}
