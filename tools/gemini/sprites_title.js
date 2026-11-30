// Hand-crafted 192x96 (res 2 = 96x48 at res 1) 4-frame animated title banner vignette
// ("title_art" for v1.6 title screen, cycled at 2 fps).
// Depicts a sunlit field-naturalist ant farm cross-section:
// - Morning sky with soft pixel clouds, swaying grass blades, berry sprout, toadstool & pebble
// - Sunlit crater entrance mound leading into a carved underground tunnel network
// - Four warm geological soil strata (topsoil, loam, terracotta clay, deep sand)
// - Left Granary chamber (seeds, berry, honeydew) & Right Royal Nursery (Queen, brood, callow nurse)
// - Embedded natural details: gnarled woody root, buried slate cobble, spiral ammonite fossil
// - 7 animated ants (surface seed & leaf foragers, junction carrier, granary worker, gallery worker, callow nurse, regal Queen)
// Reuses the existing 64-colour palette with ZERO new colours.

const W = 192;
const H = 96;

function makeGrid(w, h, fill = '.') {
  return Array.from({ length: h }, () => Array(w).fill(fill));
}

function plot(g, x, y, ch) {
  const ix = Math.round(x), iy = Math.round(y);
  if (iy >= 0 && iy < g.length && ix >= 0 && ix < g[0].length) g[iy][ix] = ch;
}

function get(g, x, y) {
  const ix = Math.round(x), iy = Math.round(y);
  if (iy >= 0 && iy < g.length && ix >= 0 && ix < g[0].length) return g[iy][ix];
  return '.';
}

// Deterministic hash for subtle organic pixel texture (no Math.random)
function hash(x, y, s = 0) {
  let n = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Smooth ground surface height curve (y of grass/soil line)
function groundY(x) {
  return 27.5 + Math.sin(x * 0.045 + 0.6) * 1.2 + Math.cos(x * 0.11) * 0.5;
}

// Ant mound height profile centered at x=84
function moundTopY(x) {
  const dx = x - 84;
  if (Math.abs(dx) > 22) return 999;
  const bell = Math.cos((dx / 22) * (Math.PI / 2));
  const h = Math.pow(Math.max(0, bell), 1.35) * 11.5;
  const crater = Math.exp(-(dx * dx) / 14) * 2.6;
  return groundY(x) - Math.max(0, h - crater);
}

function fillEllipse(g, cx, cy, rx, ry, ch) {
  const x0 = Math.floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1);
  const y0 = Math.floor(cy - ry - 1), y1 = Math.ceil(cy + ry + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const u = (x - cx) / rx, v = (y - cy) / ry;
      if (u * u + v * v <= 1) plot(g, x, y, ch);
    }
  }
}

// Compute signed distance to carved tunnels and chambers (< 0 means inside burrow)
function tunnelMask(x, y, paths, chambers) {
  let minD = 999;
  let inChamber = false;
  for (const ch of chambers) {
    const u = (x - ch.cx) / ch.rx;
    const v = (y - ch.cy) / ch.ry;
    const vAdj = v > 0.38 ? v * 1.16 : v;
    const d = Math.hypot(u, vAdj) - 1;
    const pxDist = d * Math.min(ch.rx, ch.ry);
    if (pxDist < minD) {
      minD = pxDist;
      inChamber = pxDist <= 0;
    }
  }
  for (const poly of paths) {
    for (let i = 0; i < poly.length - 1; i++) {
      const a = poly[i], b = poly[i + 1];
      const vx = b.x - a.x, vy = b.y - a.y;
      const len2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / len2));
      const px = a.x + vx * t, py = a.y + vy * t;
      const rad = a.r + (b.r - a.r) * t;
      const d = Math.hypot(x - px, y - py) - rad;
      if (d < minD) {
        minD = d;
        if (d <= 0 && !inChamber) inChamber = false;
      }
    }
  }
  return { d: minD, inChamber };
}

function stamp(g, ox, oy, rows, flipX = false) {
  const rh = rows.length, rw = rows[0].length;
  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      const sx = flipX ? rw - 1 - x : x;
      const ch = rows[y][sx];
      if (ch !== '.') plot(g, ox + x, oy + y, ch);
    }
  }
}

// Side-view pixel-art harvester worker ant (14x7), facing right (flipX=true for left).
// underground=true lifts chitin luminance (caramel-honey tones) so ants pop crisply in warm dark burrows at 1:1.
function drawWorkerAnt(g, ox, oy, frame, flipX = false, carry = null, opts = {}) {
  const { callow = false, underground = false } = opts;
  // Smooth cyclic stride bob (0 -> 1 -> 2 -> 3 -> 0 with no teleport jump)
  const stepX = (frame === 1 || frame === 2) ? (flipX ? -1 : 1) : 0;
  const stepY = (frame === 1) ? -1 : 0;
  const x0 = ox + stepX;
  const y0 = oy + stepY;

  const outline = 'k';
  const dark = callow ? 'c' : (underground ? 'b' : 'd');
  const mid = callow ? 'h' : (underground ? 'a' : 'b');
  const hi = callow ? 'L' : (underground ? 'h' : 'a');
  const spec = callow ? 'e' : (underground ? 'L' : 'h');
  const legCol = underground ? 'a' : 'k';

  const antUp = (frame === 0 || frame === 1);
  const phase = frame % 4;

  const rows = Array.from({ length: 7 }, () => Array(14).fill('.'));
  const p = (x, y, ch) => {
    if (y >= 0 && y < 7 && x >= 0 && x < 14) rows[y][x] = ch;
  };

  // Gaster (plump rounded rear, x=0..4, y=1..4)
  p(1, 1, outline); p(2, 1, outline); p(3, 1, outline);
  p(0, 2, outline); p(1, 2, mid); p(2, 2, hi); p(3, 2, spec); p(4, 2, outline);
  p(0, 3, outline); p(1, 3, dark); p(2, 3, mid); p(3, 3, hi); p(4, 3, outline);
  p(1, 4, outline); p(2, 4, dark); p(3, 4, outline);

  // Petiole + Thorax (x=5..8, y=2..4)
  p(5, 3, outline);
  p(6, 2, outline); p(7, 2, outline);
  p(6, 3, hi); p(7, 3, mid); p(8, 3, outline);
  p(6, 4, outline); p(7, 4, dark);

  // Head (x=8..11, y=1..4)
  p(9, 1, outline); p(10, 1, outline);
  p(8, 2, outline); p(9, 2, hi); p(10, 2, spec); p(11, 2, outline);
  p(8, 3, mid); p(9, 3, mid); p(10, 3, '0'); p(11, 3, outline);
  p(9, 4, outline); p(10, 4, outline);

  // Elbowed Antennae
  if (antUp) {
    p(11, 1, outline); p(12, 0, legCol); p(13, 1, hi);
  } else {
    p(11, 1, outline); p(12, 1, legCol); p(13, 2, hi);
  }

  // 3 Animated Legs (tripod gait)
  if (phase === 0) {
    p(4, 5, legCol); p(3, 6, legCol);
    p(6, 5, legCol); p(6, 6, legCol);
    p(8, 5, legCol); p(10, 6, legCol);
  } else if (phase === 1) {
    p(4, 5, legCol); p(4, 6, legCol);
    p(7, 5, legCol); p(8, 6, legCol);
    p(9, 5, legCol); p(9, 6, legCol);
  } else if (phase === 2) {
    p(5, 5, legCol); p(5, 6, legCol);
    p(6, 5, legCol); p(5, 6, legCol);
    p(8, 5, legCol); p(9, 6, legCol);
  } else {
    p(4, 5, legCol); p(3, 6, legCol);
    p(7, 5, legCol); p(7, 6, legCol);
    p(9, 5, legCol); p(10, 6, legCol);
  }

  stamp(g, x0, y0, rows.map(r => r.join('')), flipX);

  // Carried item held cleanly in mandibles
  const cx = flipX ? x0 - 1 : x0 + 12;
  const cy = y0 + (antUp ? 1 : 2);
  if (carry === 'seed') {
    stamp(g, flipX ? cx - 3 : cx - 1, cy - 1, [
      '.YY.',
      'ywYy',
      'yYyy',
      '.YY.'
    ], flipX);
  } else if (carry === 'leaf') {
    stamp(g, flipX ? cx - 4 : cx - 1, cy - 3, [
      '..33.',
      '.2321',
      '22321',
      '.111.'
    ], flipX);
  } else if (carry === 'berry') {
    stamp(g, flipX ? cx - 4 : cx - 1, cy - 2, [
      '.zZz.',
      'zZwZz',
      'zZZZz',
      '.zzz.'
    ], flipX);
  } else if (carry === 'egg') {
    stamp(g, flipX ? cx - 3 : cx - 1, cy - 1, [
      '.ew.',
      'eepe',
      '.pp.'
    ], flipX);
  }
}

// Regal Queen in the Royal Nursery (facing left, 23x10, high-contrast amber-banded gaster)
function drawQueen(g, ox, oy, frame) {
  const breathe = (frame === 1 || frame === 2);
  const antBob = (frame === 1 || frame === 3);

  const rows = [
    '.......................',
    '............kkkkkkk....',
    '..........kkaahLhaakk..',
    '...kkk...kahqqhhhqqhak.',
    '..khLk.kkkaqbbhhhbbqak.',
    '.k0hakkhLhaqbbaaaabbqk.',
    '..kkk..kbbkabbbbbbbakk.',
    '........kk..kkkkkkkk...',
    '.......a..a..a...a.....',
    '......a...a...a...a....'
  ].map(r => [...r]);

  if (antBob) {
    rows[2][1] = 'a'; rows[1][0] = 'h';
    rows[3][1] = 'k';
  } else {
    rows[3][1] = 'a'; rows[2][0] = 'h';
    rows[4][0] = 'k';
  }

  if (breathe) {
    rows[2][14] = 'e';
    rows[2][15] = 'L';
    rows[3][15] = 'L';
  }

  stamp(g, ox, oy, rows.map(r => r.join('')), false);
}

function buildTitleFrame(frame) {
  const g = makeGrid(W, H, '.');

  // 1. SUNLIT MORNING SKY (y = 0 .. ground)
  for (let y = 0; y < 34; y++) {
    for (let x = 0; x < W; x++) {
      const gy = groundY(x);
      const my = moundTopY(x);
      if (y >= Math.min(gy, my)) continue;
      if (y < 5) {
        g[y][x] = 'I';
      } else if (y < 9) {
        g[y][x] = ((x + y) % 2 === 0 && y < 7) ? 'I' : (((x + y) % 4 === 0) ? 'I' : 'j');
      } else if (y < 21) {
        g[y][x] = 'j';
      } else {
        g[y][x] = ((x + y) % 2 === 0 && y > 22) ? 'W' : 'j';
      }
    }
  }

  // Fluffy sunlit clouds (calm backdrop that frames the grass & mound)
  const clouds = [
    { cx: 30, cy: 9, rx: 14, ry: 3.8 },
    { cx: 40, cy: 10, rx: 10, ry: 3.0 },
    { cx: 21, cy: 11, rx: 8, ry: 2.5 },
    { cx: 144, cy: 8, rx: 16, ry: 4.0 },
    { cx: 158, cy: 10, rx: 11, ry: 3.0 },
    { cx: 132, cy: 10, rx: 9, ry: 2.6 },
    { cx: 92, cy: 6, rx: 10, ry: 2.5 }
  ];
  for (const cl of clouds) {
    for (let y = Math.floor(cl.cy - cl.ry); y <= Math.ceil(cl.cy + cl.ry); y++) {
      for (let x = Math.floor(cl.cx - cl.rx); x <= Math.ceil(cl.cx + cl.rx); x++) {
        if (y < 0 || y >= 22 || x < 0 || x >= W) continue;
        const u = (x - cl.cx) / cl.rx, v = (y - cl.cy) / cl.ry;
        if (u * u + v * v <= 1) g[y][x] = v > 0.35 ? 'W' : 'w';
      }
    }
  }

  // 2. LAYERED GEOLOGICAL SOIL STRATA (groundY .. H-1)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const gy = groundY(x);
      if (y < gy) continue;
      const depth = y - gy;
      const w1 = 13 + Math.sin(x * 0.055) * 2.2 + Math.cos(x * 0.13) * 0.9; // topsoil -> loam
      const w2 = 33 + Math.sin(x * 0.04 + 1.5) * 2.8 + Math.cos(x * 0.11) * 1.1; // loam -> clay
      const w3 = 52 + Math.sin(x * 0.05 + 3.1) * 2.4; // clay -> deep sand
      const h = hash(x, y, 7);
      const h2 = hash(x >> 1, y >> 1, 13);

      let col;
      if (depth < 2.2) {
        col = h < 0.35 ? 'd' : 'D';
      } else if (depth < w1) {
        const nearB = depth > w1 - 2.5;
        if (nearB && ((x + y) % 2 === 0)) col = 's';
        else col = h < 0.12 ? 'd' : (h > 0.84 ? 's' : 'D');
      } else if (depth < w2) {
        const nearB = depth > w2 - 2.5;
        if (nearB && ((x + y) % 2 === 0)) col = 'U';
        else col = h < 0.14 ? 'D' : (h > 0.85 ? 'S' : (h2 > 0.92 ? 'D' : 's'));
      } else if (depth < w3) {
        const nearB = depth > w3 - 2.5;
        if (nearB && ((x + y) % 2 === 0)) col = 'S';
        else col = h < 0.16 ? 'u' : (h > 0.78 ? 'v' : (h > 0.65 ? 's' : 'U'));
      } else {
        col = h < 0.16 ? 's' : (h > 0.86 ? 't' : (h > 0.62 ? 'P' : 'S'));
      }
      g[y][x] = col;
    }
  }

  // Scattered tiny embedded soil crumbs/pebbles
  for (let i = 0; i < 40; i++) {
    const px = Math.floor(hash(i, 1, 31) * (W - 6)) + 3;
    const py = Math.floor(hash(i, 2, 31) * (H - 36)) + 33;
    const col = i % 3 === 0 ? 'o' : (i % 3 === 1 ? 'P' : 'd');
    plot(g, px, py, col);
    if (i % 4 === 0) plot(g, px + 1, py, col === 'o' ? 'O' : 's');
  }

  // 3. RAISED SUNLIT ANT MOUND (x = 62..106)
  for (let x = 62; x <= 106; x++) {
    const top = moundTopY(x);
    const bot = groundY(x) + 2;
    for (let y = Math.floor(top); y <= Math.ceil(bot); y++) {
      if (y < 0 || y >= H) continue;
      const dx = x - 84;
      const relY = y - top;
      const h = hash(x, y, 19);
      if (relY < 1.3) {
        g[y][x] = dx < 2 ? 'l' : (dx < 10 ? 't' : 'S');
      } else if (dx < -4) {
        g[y][x] = h > 0.65 ? 't' : (h < 0.18 ? 's' : 'S');
      } else if (dx < 5) {
        g[y][x] = h > 0.75 ? 't' : (h < 0.25 ? 's' : 'S');
      } else {
        g[y][x] = h > 0.78 ? 'S' : (h < 0.28 ? 'D' : 's');
      }
    }
  }

  // 4. CARVED UNDERGROUND TUNNEL NETWORK & CHAMBERS
  // Warm roasted-umber interior ('d' with soft 'D' chamber warmth and 'K' arch shadow)
  // so every underground ant pops crisply against the burrow walls even at 1:1!
  const chambers = [
    // Left Granary / Food Store chamber
    { cx: 44, cy: 56, rx: 23, ry: 11 },
    // Right Deep Royal & Brood Nursery chamber
    { cx: 120, cy: 73, rx: 30, ry: 12.5 },
    // Upper-right gallery vestibule
    { cx: 138, cy: 46, rx: 11.5, ry: 6.5 }
  ];

  const paths = [
    // Main entrance shaft from mound crater down to central junction
    [
      { x: 84, y: 21, r: 3.4 },
      { x: 83, y: 28, r: 3.9 },
      { x: 80, y: 37, r: 4.2 },
      { x: 78, y: 47, r: 4.5 }
    ],
    // Branch left to Granary chamber
    [
      { x: 78, y: 47, r: 4.4 },
      { x: 68, y: 52, r: 4.3 },
      { x: 56, y: 55, r: 4.6 }
    ],
    // Main shaft down-right into Royal Chamber
    [
      { x: 78, y: 47, r: 4.4 },
      { x: 84, y: 60, r: 4.3 },
      { x: 92, y: 71, r: 4.6 },
      { x: 102, y: 74, r: 5.2 }
    ],
    // Upper-right foraging gallery
    [
      { x: 81, y: 37, r: 4.1 },
      { x: 100, y: 41, r: 4.5 },
      { x: 120, y: 44, r: 4.5 },
      { x: 135, y: 46, r: 4.6 }
    ],
    // Connecting shaft from upper-right vestibule down into east end of Royal Chamber
    [
      { x: 141, y: 48, r: 4.0 },
      { x: 146, y: 59, r: 4.0 },
      { x: 144, y: 70, r: 4.3 }
    ]
  ];

  for (let y = 20; y < H - 1; y++) {
    for (let x = 2; x < W - 2; x++) {
      if (y < Math.min(groundY(x), moundTopY(x)) + 2 && Math.abs(x - 84) > 5) continue;
      const m = tunnelMask(x, y, paths, chambers);
      if (m.d <= 0) {
        const up = tunnelMask(x, y - 1.6, paths, chambers).d;
        const upDeep = tunnelMask(x, y - 3.2, paths, chambers).d;
        const down = tunnelMask(x, y + 1.4, paths, chambers).d;
        const h = hash(x, y, 41);
        if (up > 0.15) {
          // Recessed dark ceiling shadow
          g[y][x] = up > 0.85 ? 'k' : 'K';
        } else if (upDeep > 0.4) {
          // Soft ceiling gradient
          g[y][x] = h < 0.4 ? 'K' : 'd';
        } else if (down > 0.35) {
          // Warm packed floor strip
          g[y][x] = m.inChamber ? (h > 0.45 ? 'D' : 'd') : (h > 0.65 ? 'D' : 'd');
        } else if (m.inChamber) {
          // Cozy warm roasted-umber chamber back wall ('d' with subtle 'D' dapple)
          g[y][x] = (h > 0.78 && (x + y) % 2 === 0) ? 'D' : (h < 0.14 ? 'K' : 'd');
        } else {
          // Tunnels: crisp 'd' interior with subtle 'K' depth grain
          g[y][x] = h < 0.28 ? 'K' : 'd';
        }
      } else if (m.d <= 1.35) {
        // 1px crisp dark soil rim outlining tunnels & chambers against all strata
        if (y >= groundY(x) || Math.abs(x - 84) <= 7) {
          const up = tunnelMask(x, y - 1.6, paths, chambers).d;
          g[y][x] = up <= 0 ? 'd' : 'K';
        }
      }
    }
  }

  // Sunlit crater back-lip + dark oval burrow mouth at mound apex
  for (let x = 79; x <= 89; x++) {
    const by = Math.round(moundTopY(x));
    plot(g, x, by, x < 85 ? 'l' : 't');
    plot(g, x, by + 1, x < 85 ? 't' : 'S');
  }
  fillEllipse(g, 84, 21.8, 4.0, 1.9, 'k');
  fillEllipse(g, 84, 22.1, 2.6, 1.1, '0');

  // 5. EMBEDDED NATURAL DETAILS (woody roots, buried stone, ammonite fossil)
  // 5a. Gnarled woody tree root at far-left topsoil/loam (rich warm bark browns s/S/D, not bleached white)
  const rootSegs = [
    [[11, 26], [13, 33], [16, 39], [19, 45]],
    [[13, 33], [8, 38], [5, 42]],
    [[15, 37], [22, 40], [26, 42]],
    [[16, 39], [12, 46], [10, 50]]
  ];
  for (const seg of rootSegs) {
    for (let i = 0; i < seg.length - 1; i++) {
      const [x1, y1] = seg[i], [x2, y2] = seg[i + 1];
      const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 2;
      const thick = i === 0 ? 1.7 : 0.95;
      for (let s = 0; s <= steps; s++) {
        const t = s / (steps || 1);
        const rx = x1 + (x2 - x1) * t, ry = y1 + (y2 - y1) * t;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const d = Math.hypot(dx, dy);
            const px = Math.round(rx + dx), py = Math.round(ry + dy);
            if (tunnelMask(px, py, paths, chambers).d <= 1.2) continue;
            if (d <= thick) {
              plot(g, px, py, dy < 0 ? 'S' : (dx < 0 ? 's' : 'D'));
            } else if (d <= thick + 0.85) {
              const cur = get(g, px, py);
              if (cur !== 'S' && cur !== 's') plot(g, px, py, 'k');
            }
          }
        }
      }
    }
  }

  // 5b. Smaller woody root tendrils on upper-right loam
  const rightRoot = [
    [[168, 28], [166, 35], [162, 41]],
    [[167, 34], [173, 38], [177, 43]],
    [[166, 36], [168, 43]]
  ];
  for (const seg of rightRoot) {
    for (let i = 0; i < seg.length - 1; i++) {
      const [x1, y1] = seg[i], [x2, y2] = seg[i + 1];
      const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 2;
      for (let s = 0; s <= steps; s++) {
        const t = s / (steps || 1);
        const rx = Math.round(x1 + (x2 - x1) * t), ry = Math.round(y1 + (y2 - y1) * t);
        plot(g, rx, ry - 1, 'S');
        plot(g, rx, ry, 's');
        plot(g, rx, ry + 1, 'k');
      }
    }
  }

  // 5c. Buried Slate Cobble Stone in lower-left clay/sand
  stamp(g, 18, 75, [
    '......oooooo.......',
    '....oo666666oo.....',
    '...o666666666Oo....',
    '..o66OOOOOOOO6Oo...',
    '.o6OOOOoOOOOOOOog..',
    'o6OOOOOoOOOOOOOOg..',
    'oOOOOOOOooOOOOOog..',
    'oOOOOOOOOoOOOOoog..',
    'oOOOOOOOOOOOOOogg..',
    '.oOOOOoOOOOOOogg...',
    '.gooooOOOOOooogg...',
    '..ggoooooooooNN....',
    '....gNNNNNNNNg.....'
  ]);

  // 5d. Buried Spiral Ammonite Fossil in lower-right deep sand
  stamp(g, 166, 71, [
    '....kkkkkk....',
    '..kkppeeppkk..',
    '.kpeeeppppeek.',
    '.kpekkPPkkpek.',
    'kpekPeeeePkpkk',
    'kpePekkPkePpek',
    'kpePePkPkePpek',
    'kpePekkPkePpek',
    'kpekPeeeePkpkk',
    '.kpekkPPkkpek.',
    '.kppPeeeePppk.',
    '..kkPPppPPkk..',
    '....kkkkkk....'
  ]);

  // 6. CHAMBER CONTENTS: GRANARY FOOD PILE & ROYAL BROOD CLUTCH
  const seed = ['.YY.', 'ywYy', 'yYyy', '.YY.'];
  const berry = ['.12.', 'zZwz', 'zZZz', '.zz.'];
  const honeydew = ['.A.', 'AwA', 'HHA', '.H.'];
  stamp(g, 25, 59, seed);
  stamp(g, 30, 60, seed);
  stamp(g, 27, 56, seed);
  stamp(g, 34, 59, berry);
  stamp(g, 38, 61, seed);
  stamp(g, 32, 56, honeydew);
  stamp(g, 41, 59, seed);

  const egg = ['.w.', 'ewe', '.p.'];
  const larva = ['.ee.', 'ewpe', 'eP.p', '.pp.'];
  stamp(g, 101, 79, egg);
  stamp(g, 105, 80, egg);
  stamp(g, 103, 77, egg);
  stamp(g, 108, 78, larva);
  stamp(g, 113, 80, egg);
  stamp(g, 112, 77, egg);

  // 7. ANIMATED GRASS LINE, BERRY SPROUT, TOADSTOOL & PEBBLE
  const sway = [0, 1, 1, 0][frame];
  const swayAlt = [0, 0, -1, 0][frame];

  for (let x = 0; x < W; x++) {
    if (x > 67 && x < 101) continue;
    const gy = Math.round(groundY(x));
    plot(g, x, gy, '1');
    plot(g, x, gy - 1, hash(x, 1, 5) > 0.35 ? '2' : '1');
    plot(g, x, gy + 1, hash(x, 2, 5) > 0.5 ? 'B' : '1');

    const r = hash(x, 9, 55);
    if (r > 0.36) {
      const h = 2 + Math.floor(hash(x, 10, 55) * 5);
      const lean = (hash(x, 11, 55) > 0.5 ? 1 : -1);
      const tipSway = (x % 3 === 0) ? sway : swayAlt;
      for (let k = 1; k <= h; k++) {
        const bx = x + (k >= h - 1 ? lean + tipSway : (k >= 3 ? lean : 0));
        const by = gy - 1 - k;
        const ch = k === h ? '3' : (k >= h - 1 ? '2' : '1');
        plot(g, bx, by, ch);
      }
    }
  }

  // 7a. Left animated wild berry sprout (bobbing leaves + glossy red berry)
  const bOff = [0, 1, 1, 0][frame];
  for (let i = 0; i < 9; i++) {
    plot(g, 23 + (i > 4 ? bOff : 0), 26 - i, '1');
  }
  stamp(g, 17 + bOff, 18 - (frame === 1 ? 1 : 0), ['.33.', '3221', '.11.']);
  stamp(g, 25 + bOff, 19 + (frame === 2 ? 1 : 0), ['.33.', '1223', '.11.']);
  stamp(g, 21 + bOff, 14, ['.12.', 'zZwz', 'zZZz', '.zz.']);

  // 7b. Right warm woodland toadstool & smooth grey pebble (pops clearly against pale sky!)
  stamp(g, 160, 19, [
    '..RRRR..',
    '.RmmeRR.',
    'RmmRmmrR',
    'kDDDDDDk',
    '...ep...',
    '...ep...',
    '..Deep..'
  ]);
  stamp(g, 173, 24, [
    '.66O.',
    '6OOOo',
    '.ooo.'
  ]);

  // Stray grass blades hugging the mound flanks
  plot(g, 66, 26, '1'); plot(g, 65 + sway, 25, '2'); plot(g, 65 + sway, 24, '3');
  plot(g, 102, 26, '1'); plot(g, 103 + sway, 25, '2'); plot(g, 104 + sway, 24, '3');

  // 8. SEVEN ANIMATED ANTS BRINGING THE COLONY TO LIFE!
  // Surface Left: Forager marching right toward mound carrying a golden seed
  drawWorkerAnt(g, 43, 20, frame, false, 'seed');

  // Surface Right: Forager marching left toward mound carrying a bright green leaf
  drawWorkerAnt(g, 125, 20, (frame + 2) % 4, true, 'leaf');

  // Central Junction: Worker stepping down-left toward the Granary with a golden seed
  drawWorkerAnt(g, 70, 47, (frame + 3) % 4, true, 'seed', { underground: true });

  // Left Granary: Worker carrying a bright red berry to the granary pile
  drawWorkerAnt(g, 49, 57, (frame + 1) % 4, true, 'berry', { underground: true });

  // Upper-Right Gallery: Worker marching rightward carrying a bright green leaf bit
  drawWorkerAnt(g, 105, 39, (frame + 2) % 4, false, 'leaf', { underground: true });

  // Royal Chamber Left: Pale amber callow nurse tending the egg & larva clutch
  drawWorkerAnt(g, 89, 75, (frame + 1) % 4, false, 'egg', { callow: true, underground: true });

  // Royal Chamber Center-Right: Regal Queen with banded amber gaster & animated antennae
  drawQueen(g, 118, 73, frame);

  return g.map(r => r.join(''));
}

const TITLE_SPRITES = {
  title_art: {
    w: W,
    h: H,
    frames: [0, 1, 2, 3].map(buildTitleFrame)
  }
};

module.exports = { TITLE_SPRITES };
