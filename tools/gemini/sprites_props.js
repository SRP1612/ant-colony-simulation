// Hand-crafted res-2 terrain props (v1.4 contract / art pack v5):
// 7 scenery & obstacle props, each with 4 distinct variety frames (28 unique frames total).
// Top-down view, consistent top-left lighting, soft translucent lower-right contact shadow (':'),
// naturalistic colours reusing the shared 64-colour palette, reading cleanly on forest moss/litter,
// desert sand, and dark jungle humus — and never reading as food or ants.

function makeGrid(w, h) {
  return Array.from({ length: h }, () => Array(w).fill('.'));
}

function toStrings(g) {
  return g.map(r => r.join(''));
}

function plot(g, x, y, ch) {
  if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = ch;
}

// Parse an exact WxH ASCII grid array and optionally stamp a soft lower-right ':' contact shadow
function fromAscii(w, h, rows, shadowOffsets = [[1, 1]]) {
  if (rows.length !== h) throw new Error(`Expected ${h} rows, got ${rows.length}`);
  const g = makeGrid(w, h);
  for (let y = 0; y < h; y++) {
    if ([...rows[y]].length !== w) throw new Error(`Row ${y} len ${[...rows[y]].length} != ${w}`);
    for (let x = 0; x < w; x++) g[y][x] = rows[y][x];
  }
  if (shadowOffsets && shadowOffsets.length) {
    const src = g.map(r => [...r]);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (src[y][x] === '.' || src[y][x] === ':') continue;
        for (const [dx, dy] of shadowOffsets) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && g[ny][nx] === '.') {
            g[ny][nx] = ':';
          }
        }
      }
    }
  }
  return toStrings(g);
}

// ============================================================================
// 1. LOG (36x18, 4 frames) — Fallen bark-covered branch-logs seen from above
// Rotation-invariant overhead cylindrical crown lighting (brightest along trunk centerline,
// curving smoothly into shade on both flanks + symmetric 1-px ':' contact AO) so logs look
// properly lit both horizontally (rot=0/2) and rotated 90 degrees vertically (rot=1/3).
// ============================================================================
function buildLogFrame(cfg) {
  const W = 36, H = 18;
  const g = makeGrid(W, H);
  const body = Array.from({ length: H }, () => Array(W).fill(null));

  // Evaluate distance to main trunk curve and optional side stub(s)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // Main trunk
      if (x >= cfg.x0 && x <= cfg.x1) {
        const t = (x - cfg.x0) / (cfg.x1 - cfg.x0);
        const cy = cfg.cyFn(t);
        const rad = cfg.radFn(t);
        // Slightly jagged broken ends
        const endSlackL = (x - cfg.x0) < 2.2 ? Math.sin(y * 1.9 + cfg.seed) * 0.85 : 0;
        const endSlackR = (cfg.x1 - x) < 2.2 ? Math.cos(y * 1.7 + cfg.seed) * 0.85 : 0;
        if (x >= cfg.x0 + endSlackL && x <= cfg.x1 + endSlackR) {
          const dy = y - cy;
          if (Math.abs(dy) <= rad) {
            body[y][x] = { part: 'main', t, ny: dy / rad, absNy: Math.abs(dy) / rad, rad, x, y };
          }
        }
      }
      // Optional side stub / fork branch (uses radial distance from branch centerline for rotation invariance)
      if (cfg.branches) {
        for (const br of cfg.branches) {
          const vx = br.x1 - br.x0, vy = br.y1 - br.y0;
          const len2 = vx * vx + vy * vy;
          const u = ((x - br.x0) * vx + (y - br.y0) * vy) / len2;
          if (u >= 0 && u <= 1) {
            const px = br.x0 + vx * u, py = br.y0 + vy * u;
            const d = Math.hypot(x - px, y - py);
            const r = br.r0 * (1 - u) + br.r1 * u;
            if (d <= r) {
              const absNy = d / (r || 1);
              if (!body[y][x] || u > 0.35) {
                body[y][x] = { part: 'branch', t: u, ny: absNy, absNy, rad: r, x, y, br };
              }
            }
          }
        }
      }
    }
  }

  // Shade cylinder bark symmetrically around the top crown + outline + end grain
  const pal = cfg.weathered
    ? { rim: 'k', dark: 'g', mid: 'Q', warm: 'D', lit: 's', hi: 'J', cut1: 'P', cut2: 'p' }
    : { rim: 'k', dark: 'K', mid: 'd', warm: 'D', lit: 's', hi: 'S', cut1: 'P', cut2: 'p' };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const it = body[y][x];
      if (!it) continue;
      const isEdge =
        !body[y - 1]?.[x] || !body[y + 1]?.[x] || !body[y]?.[x - 1] || !body[y]?.[x + 1];

      // Cut / broken wood end-cap on specified end(s)
      const isRightCut = it.part === 'main' && cfg.rightCut && x >= cfg.x1 - 2 && it.absNy < 0.78;
      const isLeftCut = it.part === 'main' && cfg.leftCut && x <= cfg.x0 + 2 && it.absNy < 0.78;
      const isHollow = it.part === 'main' && cfg.hollowRight && x >= cfg.x1 - 3 && it.absNy < 0.62;

      if (isHollow) {
        g[y][x] = it.absNy < 0.32 && x >= cfg.x1 - 2 ? '0' : 'K';
        continue;
      }
      if (isRightCut || isLeftCut) {
        const ring = it.absNy < 0.35;
        g[y][x] = ring ? pal.cut2 : pal.cut1;
        continue;
      }

      if (isEdge) {
        // Crisp dark bark outline all around (identical under 0/90/180/270 deg rotation & mirror)
        g[y][x] = pal.rim;
        continue;
      }

      // Lengthwise bark furrow texture, symmetric overhead cylinder falloff from centerline
      const furrow = Math.sin(y * 1.65 + Math.sin(x * 0.35 + cfg.seed) * 1.4 + cfg.seed);
      const ridge = Math.cos(x * 0.42 + Math.abs(it.ny) * 3.0 + cfg.seed * 2);

      if (it.absNy < 0.30) {
        g[y][x] = furrow > 0.22 ? pal.hi : pal.lit;
      } else if (it.absNy < 0.56) {
        g[y][x] = furrow < -0.55 ? pal.mid : ridge > 0.35 ? pal.lit : pal.warm;
      } else if (it.absNy < 0.80) {
        g[y][x] = furrow < -0.45 ? pal.dark : ridge > 0.45 ? pal.warm : pal.mid;
      } else {
        g[y][x] = furrow > 0.55 ? pal.mid : pal.dark;
      }
    }
  }

  // Optional gnarled knot ring(s) centered on the bark crown (rotation-invariant)
  if (cfg.knots) {
    for (const [kx, ky] of cfg.knots) {
      plot(g, kx, ky, 'K');
      plot(g, kx - 1, ky, 's');
      plot(g, kx + 1, ky, 's');
      plot(g, kx, ky - 1, 'd');
      plot(g, kx, ky + 1, 'd');
    }
  }

  // Optional woodland moss patches clinging along the upper crown of the log
  if (cfg.moss) {
    for (const [mx, my, ch] of cfg.moss) {
      if (body[my]?.[mx]) plot(g, mx, my, ch);
    }
  }

  // Optional tiny pale shelf-bracket lichen fleck on bark
  if (cfg.lichen) {
    for (const [lx, ly, ch] of cfg.lichen) {
      plot(g, lx, ly, ch);
    }
  }

  // Optional pale snapped heartwood dots (e.g. broken branch tips)
  if (cfg.snaps) {
    for (const [sx, sy, ch] of cfg.snaps) plot(g, sx, sy, ch);
  }

  // Symmetric 1-px ambient-occlusion contact shadow hugging the whole log perimeter
  // so 90-degree vertical rotation & mirroring never flip the shadow to the wrong side
  const src = g.map(r => [...r]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (src[y][x] === '.' || src[y][x] === ':') continue;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < W && ny >= 0 && ny < H && g[ny][nx] === '.') {
          g[ny][nx] = ':';
        }
      }
    }
  }

  return toStrings(g);
}

const LOG_FRAMES = [
  // Frame 0: Classic straight tapered mossy forest log with pale snapped right end
  buildLogFrame({
    x0: 2, x1: 32, seed: 1.2,
    cyFn: t => 8.5 + Math.sin(t * 3.1) * 0.65,
    radFn: t => 4.3 - t * 0.75 + Math.sin(t * 5.0) * 0.25,
    rightCut: true,
    knots: [[14, 9]],
    moss: [
      [7, 7, '1'], [8, 7, '2'], [9, 7, '1'], [7, 8, '1'], [8, 8, '3'], [9, 8, '2'], [10, 8, '1'], [8, 9, '1'],
      [21, 7, '1'], [22, 7, '2'], [23, 7, '1'], [21, 8, '2'], [22, 8, '3'], [23, 8, '1']
    ]
  }),

  // Frame 1: Gently curved knotty log with stubby broken upper-left side branch
  buildLogFrame({
    x0: 2, x1: 33, seed: 2.7,
    cyFn: t => 9.8 - Math.sin(t * Math.PI) * 1.7,
    radFn: t => 3.7 + Math.sin(t * Math.PI) * 0.65,
    leftCut: true,
    branches: [{ x0: 12, y0: 7.5, x1: 8, y1: 2.5, r0: 2.5, r1: 1.6 }],
    knots: [[20, 8], [26, 9]],
    moss: [
      [15, 7, '1'], [16, 7, '2'], [17, 7, '2'], [15, 8, '1'], [16, 8, '3'], [17, 8, '1'],
      [10, 5, '1'], [11, 6, '2']
    ],
    snaps: [[8, 2, 'P'], [9, 2, 'p']]
  }),

  // Frame 2: Slightly angled hollow-ended mossy forest log with tiny pale shelf lichen
  buildLogFrame({
    x0: 2, x1: 32, seed: 4.1,
    cyFn: t => 7.2 + t * 2.4 + Math.sin(t * 4.2) * 0.4,
    radFn: t => 4.0 + Math.cos(t * 3.0) * 0.35,
    hollowRight: true,
    knots: [[11, 8]],
    moss: [
      [6, 7, '1'], [7, 7, '2'], [8, 7, '1'], [6, 8, '2'], [7, 8, '3'], [8, 8, '1'],
      [17, 8, '1'], [18, 8, '2'], [19, 8, '1'], [18, 9, '2']
    ],
    lichen: [
      [23, 8, 'p'], [24, 8, 'e'], [25, 8, 'p'], [24, 9, 'P']
    ]
  }),

  // Frame 3: Weathered forked Y-split deadwood snag (grey-brown sun-bleached bark)
  buildLogFrame({
    x0: 2, x1: 33, seed: 5.8,
    weathered: true,
    cyFn: t => 9.2 - t * 2.1,
    radFn: t => 4.2 - t * 2.5,
    leftCut: true,
    branches: [{ x0: 17, y0: 8.6, x1: 31, y1: 12.6, r0: 2.7, r1: 1.4 }],
    knots: [[12, 9]],
    moss: [
      [9, 7, '1'], [10, 7, '2'], [11, 7, '1'], [10, 8, '2']
    ],
    snaps: [[32, 7, 'P'], [31, 12, 'P']]
  })
];

// ============================================================================
// 2. STONE (18x18, 4 frames) — Flat-topped stones seen from above with soft shadow
// Solid sunlit plateau + crisp beveled facets + subtle hairline cracks (never looks like entrance hole!)
// ============================================================================
const STONE_FRAMES = [
  // Frame 0: Faceted flat-topped cool river stone (irregular organic polygon, clearly not a round crater)
  fromAscii(18, 18, [
    '..................',
    '......oooooo......',
    '....oo666666oo....',
    '..oo666666666Oo...',
    '.o666OOOOOOO66Oo..',
    '.o66OOOOOOOOOOog..',
    'o66OOOOoOOOOOOog..',
    'o6OOOOOoOOOOOOg...',
    'o6OOOOOOoOOOOog...',
    '.oOOOOOOOOOOOog...',
    '.oOOOoOOOOOOOog...',
    '..oOOooOOOOOogg...',
    '..ooOOoooOOOgg....',
    '...goooooooogg....',
    '.....gggggggg.....',
    '..................',
    '..................',
    '..................'
  ], [[1, 1], [1, 2], [2, 1]]),

  // Frame 1: Angular flat-topped desert/fieldstone slate slab with stepped ledge & crack
  fromAscii(18, 18, [
    '..................',
    '.......ggggg......',
    '.....ggJJJJJgg....',
    '...ggJJJJJJJJJg...',
    '..gJJJ6666JJQQg...',
    '.gJJ66OOOOOQQQog..',
    '.gJ6OOQQQQQgoQQg..',
    'gJJOOQQQQQgQQQQg..',
    'gJOOQQQQQgQQQQog..',
    'gJOOQQQQgQQQQQog..',
    '.gOOQQQgQQQQQogg..',
    '.gOQQQQQQQQQogg...',
    '..gQQQQQQQQogg....',
    '..goQQQQooogg.....',
    '...ggooooogg......',
    '.....ggggg........',
    '..................',
    '..................'
  ], [[1, 1], [1, 2], [2, 1]]),

  // Frame 2: Broad oblong mossy woodland fieldstone with nestled moss patch on top-left
  fromAscii(18, 18, [
    '..................',
    '..................',
    '....ooooooo.......',
    '..oo6612166oo.....',
    '.o6612211666Oo....',
    '.o66611OOOOOOoo...',
    'o66OOOOOOOOOOOog..',
    'o6OOOOOOOOOOOOog..',
    'oOOOOOOoOOOOOOog..',
    'oOOOOOooOOOOOOog..',
    'oOOOOOOOOOOOOogg..',
    '.oOOOOoOOOOOOgg...',
    '.gooooOOOOooogg...',
    '..ggooooooooogg...',
    '....ggggggggg.....',
    '..................',
    '..................',
    '..................'
  ], [[1, 1], [1, 2], [2, 1]]),

  // Frame 3: Paired flat stepping-stones (warm taupe main slab + smaller overlapping cool slate stone)
  fromAscii(18, 18, [
    '..................',
    '......gggggg......',
    '....ggJJJJJJg.....',
    '...gJJJJQQJJJg....',
    '...gJJQQQQQQQg....',
    '..gJJQQQQQQQQog...',
    '..gJQQQQQQQQQog...',
    '.ooooQQQQQQQQog...',
    'o6666oQQQQQQogg...',
    'o66OOOoQQQQogg....',
    'o6OOOOogQQogg.....',
    'oOOOOOoggggg......',
    '.oOOOOog..........',
    '.goooogg..........',
    '..ggggg...........',
    '..................',
    '..................',
    '..................'
  ], [[1, 1], [1, 2], [2, 1]])
];

// ============================================================================
// 3. PEBBLES (12x12, 4 frames) — Small scattered smooth pebbles with open ground between them
// ============================================================================
const PEBBLES_FRAMES = [
  // Frame 0: 3-pebble triangle (cool grey + warm taupe + tiny pale chip)
  fromAscii(12, 12, [
    '............',
    '..oo........',
    '.o66o.......',
    '.oOOg.......',
    '..gg....gg..',
    '.......gJJg.',
    '.......gQQg.',
    '..oo....gg..',
    '.o6Oo.......',
    '..gg........',
    '............',
    '............'
  ], [[1, 1]]),

  // Frame 1: 4-pebble diagonal gravel drift
  fromAscii(12, 12, [
    '............',
    '......oo....',
    '.....o66o...',
    '..gg..og....',
    '.gJPg.......',
    '.gQDg...oo..',
    '..gg...o6Og.',
    '........gg..',
    '...oo.......',
    '..o6Og......',
    '...gg.......',
    '............'
  ], [[1, 1]]),

  // Frame 2: Pair of smooth flat river pebbles + tiny sand-pebble chip
  fromAscii(12, 12, [
    '............',
    '............',
    '.ooo........',
    'o66Oo.......',
    'oOOOg.......',
    '.ggg...ggg..',
    '......gJJJg.',
    '......gQQQg.',
    '..oo...ggg..',
    '..og........',
    '............',
    '............'
  ], [[1, 1]]),

  // Frame 3: Open ring scatter of 4 varied cool & warm pebbles
  fromAscii(12, 12, [
    '............',
    '.oo.........',
    'o6Og....gg..',
    '.gg....gJPg.',
    '........gg..',
    '............',
    '........oo..',
    '.ggg...o6Og.',
    'gJQQg...gg..',
    '.ggg........',
    '............',
    '............'
  ], [[1, 1]])
];

// ============================================================================
// 4. TWIG (24x12, 4 frames) — Thin fallen woody twigs with delicate forks & snapped tips
// Mostly transparent canvas; 2-3 px stem with top-left highlight & 1-px lower-right shadow.
// ============================================================================
const TWIG_FRAMES = [
  // Frame 0: Gently arched horizontal twig with crisp Y-fork on right and tiny top nub
  fromAscii(24, 12, [
    '........................',
    '..................sP....',
    '.................sD.....',
    '........sD......sD......',
    '.........sD....sD.......',
    '...PssSSSSsSSSsD........',
    '..dDDDDDddDDDDDsSSSsP...',
    '.................dDDd...',
    '........................',
    '........................',
    '........................',
    '........................'
  ], [[1, 1]]),

  // Frame 1: Diagonal slender snapped twig (top-left to bottom-right) with upward spur
  fromAscii(24, 12, [
    '........................',
    '..Ps....................',
    '...sSs..........Ps......',
    '....dDsSs......sD.......',
    '.......dDsSs..sD........',
    '..........dDsSD.........',
    '............dDsSs.......',
    '...............dDsSsP...',
    '..................dDd...',
    '........................',
    '........................',
    '........................'
  ], [[1, 1]]),

  // Frame 2: Straighter weathered deadwood stick with two small opposite side-spurs & knot
  fromAscii(24, 12, [
    '........................',
    '........................',
    '...........Ps...........',
    '..........sD............',
    '.........sD.............',
    '..PssSSsSDssSSsSSsP.....',
    '..dDDdDdDDdDDdDDDDd.....',
    '.............dDs........',
    '..............dDs.......',
    '...............dP.......',
    '........................',
    '........................'
  ], [[1, 1]]),

  // Frame 3: Sweeping gently curved birch/oak twig rising left-to-right with fine lower prong
  fromAscii(24, 12, [
    '........................',
    '.................Ps.....',
    '...............sSD......',
    '............sSSDd.......',
    '.........sSSDd..........',
    '......sSSDd..sSsP.......',
    '....sSSDd.....dDd.......',
    '..PsSDd.................',
    '..dDd...................',
    '........................',
    '........................',
    '........................'
  ], [[1, 1]])
];

// ============================================================================
// 5. LEAF_LITTER (18x18, 4 frames) — Dry fallen autumn leaves (NEVER fresh food-leaf green!)
// v6 readability upgrade: bolder overlapping leaf silhouettes (~45-55% coverage) and stronger
// dark-outline + bright dry-parchment/russet contrast so leaf drifts stay unmistakably legible
// on Medium maps (zoomed out) and 1:1 phone scale across moss, forest litter, and dark humus.
// ============================================================================
const LEAF_LITTER_FRAMES = [
  // Frame 0: Overlapping pair of broad pointed autumn leaves — warm cinnamon-russet + pointed dry buff leaf
  fromAscii(18, 18, [
    '..................',
    '.dd...............',
    '.duudd............',
    '.duvvUdd..........',
    '..dvvavUdd........',
    '..dUvdavvUd.......',
    '...dUUdvvvUd......',
    '...ddUUdUvvdd.....',
    '.....dUUdUvddd....',
    '......dddUdDStD...',
    '........dDStSttD..',
    '........DStSDSttD.',
    '........DSpSDSttD.',
    '.........DStDDStD.',
    '..........DDStSD..',
    '............DDDd..',
    '...............d..',
    '..................'
  ], [[0, 1], [1, 0], [0, -1], [-1, 0]]),

  // Frame 1: Bold diagonal lobed dry oak leaf (bright papery tan + crisp dark veins) + tucked russet leaf
  fromAscii(18, 18, [
    '..................',
    '......ddd.........',
    '....ddSttdd.......',
    '...dSttppttd......',
    '..dStpDDpptSd.....',
    '..dStSDtpptSd.....',
    '...ddSSDtpSDd.....',
    '..ddSttDStSD......',
    '.dUvdStDSttSD.....',
    '.dUvvdtpDSttSd....',
    '..dUvdStpDStSd....',
    '..dUUddStpDDd.....',
    '...ddd.dStpSd.....',
    '........dSSDd.....',
    '.........dDd......',
    '..........dd......',
    '...........d......',
    '..................'
  ], [[0, 1], [1, 0], [0, -1], [-1, 0]]),

  // Frame 2: Splayed trio of dry autumn birch leaves (parchment-buff, cinnamon-russet, toasted sienna)
  fromAscii(18, 18, [
    '..................',
    '..ddd.............',
    '.dSttdd.......dd..',
    '.dStpptd....ddvUd.',
    '..dSpDptd..dvavUd.',
    '..dStpDptddvvdUUd.',
    '...dStSDpddvUdUUd.',
    '....ddSSdddUddUd..',
    '......dd.dUddUd...',
    '....ddd...dddd....',
    '..ddSttdd.........',
    '.dSttDpptd...dd...',
    '.dStpDSttd..dSptd.',
    '..dSDSttSd..dSDpd.',
    '...dSSStSd...ddd..',
    '....ddddd.........',
    '..................',
    '..................'
  ], [[0, 1], [1, 0], [0, -1], [-1, 0]]),

  // Frame 3: Curled russet-copper autumn leaf with bright upturned lip + overlapping pointed buff leaf
  fromAscii(18, 18, [
    '..................',
    '....ddd...........',
    '...duvvdd.........',
    '..duvtvvUd........',
    '..dvttdvvUd.......',
    '..dvvUdvvvUd......',
    '...dUUdvavUd......',
    '...ddUUdUvvdd.....',
    '.....dUddvvUd.dd..',
    '......d.ddUUdStD..',
    '........dDStSttd..',
    '.......dStpSDSttd.',
    '.......dStSDDStSd.',
    '........dStDStSd..',
    '.........ddStSd...',
    '...........ddd....',
    '..................',
    '..................'
  ], [[0, 1], [1, 0], [0, -1], [-1, 0]])
];

// ============================================================================
// 6. MUSHROOMS (12x12, 4 frames) — Small woodland toadstool clusters (after rain)
// Slight 3/4 top-down view: domed earthy caps + dark gill underside + tiny pale stems + shadow.
// Distinct from berry (red), seed (yellow), egg (isolated white oval), and fungus (green mould).
// ============================================================================
const MUSHROOMS_FRAMES = [
  // Frame 0: Classic trio of warm fawn-ochre forest toadstools with cream stems
  fromAscii(12, 12, [
    '............',
    '....sss.....',
    '...sttts....',
    '..stSttts...',
    '..sDDDDDs...',
    '...dpepd.ss.',
    '....pep.stts',
    '.ss.dDd.sDDs',
    'stts.....pe.',
    'sDDs.....dD.',
    '.pe.........',
    '............'
  ], [[1, 1]]),

  // Frame 1: Trio of pale woodland bonnet caps (cream-taupe) with dark undersides
  fromAscii(12, 12, [
    '............',
    '.....QQQ....',
    '....QeeJQ...',
    '....QepJQ...',
    '..QQQgggQ...',
    '.QeeJ.ep....',
    '.QggQ.dg.QQ.',
    '..ep....QeeQ',
    '..dg....QggQ',
    '.........ep.',
    '............',
    '............'
  ], [[1, 1]]),

  // Frame 2: Pair of speckled russet-tan forest parasol caps (earthy terracotta + cream spots)
  fromAscii(12, 12, [
    '............',
    '...uuu......',
    '..uUvvu.....',
    '.uUevUeu....',
    '.uUvvvUu....',
    '..uDDDu..uu.',
    '...pep..uUeu',
    '...pep..uUvu',
    '...dDd..uDDu',
    '.........pe.',
    '............',
    '............'
  ], [[1, 1]]),

  // Frame 3: Staggered damp-woodland cluster of 3 ochre-parchment button caps
  fromAscii(12, 12, [
    '............',
    '.....PPP....',
    '....PpppP...',
    '....PsPpP...',
    '.PP..DDD....',
    'PppP..ep....',
    'PDDP..dD.PP.',
    '.ep.....PppP',
    '.dD.....PDDP',
    '.........ep.',
    '............',
    '............'
  ], [[1, 1]])
];

// ============================================================================
// 7. GRASS_TUFT (12x12, 4 frames) — Radiating tufts of slender grass blades
// Open transparent gaps between blades + dark grounded root shadow (never reads as carried leaf!).
// Frames 0-1: lush forest/jungle green; Frame 2: olive-with-dry-tips; Frame 3: dry desert/autumn scrub.
// ============================================================================
const GRASS_TUFT_FRAMES = [
  // Frame 0: Classic 5-blade lush forest grass tuft with tiny sunlit tips
  fromAscii(12, 12, [
    '............',
    '.....3......',
    '..3..2...3..',
    '..2..2..2...',
    '...2.1..2...',
    '.2.1.1.1..2.',
    '..11.1.1.1..',
    '...111111...',
    '....B11B....',
    '.....BB.....',
    '............',
    '............'
  ], [[1, 1]]),

  // Frame 1: Wide low-splayed 6-blade woodland sedge tuft (deep emerald-teal & green)
  fromAscii(12, 12, [
    '............',
    '............',
    '...2....2...',
    '.3.1...1..3.',
    '..2.1..1.2..',
    '..1.E.2.1...',
    '...11111..2.',
    '..21E11E11..',
    '....B11B....',
    '.....BB.....',
    '............',
    '............'
  ], [[1, 1]]),

  // Frame 2: Mixed olive-green and sun-tipped wild meadow tuft (bridges forest & desert naturally)
  fromAscii(12, 12, [
    '............',
    '....p.......',
    '.p..P....p..',
    '..P.2...P...',
    '..2.1..2....',
    '...11.1..P..',
    '..11111.2...',
    '...11211....',
    '....d11d....',
    '.....dd.....',
    '............',
    '............'
  ], [[1, 1]]),

  // Frame 3: Windswept sun-dried desert & autumn scrub bunchgrass (distinct sprawling silhouette)
  fromAscii(12, 12, [
    '............',
    '............',
    '..p....p....',
    '...P..P..p..',
    '.p..P.S.P...',
    '..P.S.sP..p.',
    '...Ss.s.SP..',
    '..Sss11sS...',
    '...DDssDD...',
    '....DDDD....',
    '............',
    '............'
  ], [[1, 1]])
];

const PROP_SPRITES = {
  log: { w: 36, h: 18, frames: LOG_FRAMES },
  stone: { w: 18, h: 18, frames: STONE_FRAMES },
  pebbles: { w: 12, h: 12, frames: PEBBLES_FRAMES },
  twig: { w: 24, h: 12, frames: TWIG_FRAMES },
  leaf_litter: { w: 18, h: 18, frames: LEAF_LITTER_FRAMES },
  mushrooms: { w: 12, h: 12, frames: MUSHROOMS_FRAMES },
  grass_tuft: { w: 12, h: 12, frames: GRASS_TUFT_FRAMES }
};

module.exports = { PROP_SPRITES };
