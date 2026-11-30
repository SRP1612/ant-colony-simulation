// Hand-crafted res-2 underground cross-section sprites (v1.5 contract / art pack v6):
// 6 underground features, each with 4 distinct variety frames (24 unique frames total).
// Seen side-on in soil cross-section, lit from above, with soft soil-contact edges (':' / 'V')
// so they sit naturally in forest browns, desert sands/reds, and dark jungle humus.
// Reuses the shared 64-colour palette with zero new colours.

function makeGrid(w, h) {
  return Array.from({ length: h }, () => Array(w).fill('.'));
}

function toStrings(g) {
  return g.map(r => r.join(''));
}

function plot(g, x, y, ch) {
  if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = ch;
}

// Parse exact WxH ASCII rows and optionally stamp soft translucent ':' soil-embedding seam
// along bottom/lower-side edges so underground features nestle cleanly into every biome's strata.
function fromAscii(w, h, rows, seamOffsets = [[0, 1], [-1, 1], [1, 1]]) {
  if (rows.length !== h) throw new Error(`Expected ${h} rows, got ${rows.length}`);
  const g = makeGrid(w, h);
  for (let y = 0; y < h; y++) {
    if ([...rows[y]].length !== w) throw new Error(`Row ${y} len ${[...rows[y]].length} != ${w}`);
    for (let x = 0; x < w; x++) g[y][x] = rows[y][x];
  }
  if (seamOffsets && seamOffsets.length) {
    const src = g.map(r => [...r]);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (src[y][x] === '.' || src[y][x] === ':' || src[y][x] === 'V' || src[y][x] === 'W') continue;
        for (const [dx, dy] of seamOffsets) {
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
// 1. BURIED_STONE (18x18, 4 frames) — Side-on embedded stone in soil cross-section
// Undiggable obstacle; tunnels route around it. Overhead lighting (bright top ridge,
// shaded rounded belly), cool slate/granite/limestone tones that pop on all 3 biomes' strata,
// and soft ':' soil-contact seam around the embedded underside.
// ============================================================================
const BURIED_STONE_FRAMES = [
  // Frame 0: Smooth rounded river cobble embedded sideways with top highlight & hairline fracture
  fromAscii(18, 18, [
    '..................',
    '..................',
    '.....oooooo.......',
    '...oo666666oo.....',
    '..o666666666Oo....',
    '.o66OOOOOOOO6Oo...',
    '.o6OOOOoOOOOOOog..',
    'o6OOOOOoOOOOOOOg..',
    'oOOOOOOooOOOOOog..',
    'oOOOOOOOoOOOOoog..',
    'oOOOOOOOOOOOOogg..',
    '.oOOOOoOOOOOogg...',
    '.gooooOOOOooogg...',
    '..ggooooooooNN....',
    '....gNNNNNNNg.....',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]]),

  // Frame 1: Angular chiseled granite block with diagonal cleavage plane & warm mineral flecks
  fromAscii(18, 18, [
    '..................',
    '......oooooo......',
    '....oo666666o.....',
    '...o66666666Oo....',
    '..o666OOOO66OOo...',
    '.o66OOQQOOoOOOOo..',
    '.o6OOQJQOoOOOOOg..',
    'o6OOOOOOoOOOOOOg..',
    'oOOOOOOoOOQQOOog..',
    'oOOOOOoOOQQOOOog..',
    '.oOOOoOOOOOOOogg..',
    '.oOOoOOOOOOOOgg...',
    '..ooOOOOoooogg....',
    '...gooooooogg.....',
    '....gNNNNNNg......',
    '.....gggggg.......',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1]]),

  // Frame 2: Stratified pale limestone-sandstone cobble with horizontal bedding & cool underside
  fromAscii(18, 18, [
    '..................',
    '..................',
    '....gggggggg......',
    '..ggJJJJJJJJgg....',
    '.gJJJ66666JJJQg...',
    '.gJJQQQQQQQQQQg...',
    'gJJQQggggQQQQQQg..',
    'gJQQQQQQQQQQQJog..',
    'gQQQQQQQQgQQQQog..',
    'gQQQQgggQQQQQoog..',
    '.gQQQQQQQQQQoog...',
    '.goQQQQQQQQoog....',
    '..gooooooooog.....',
    '...gNNNNNNNNg.....',
    '.....gggggg.......',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]]),

  // Frame 3: Wedged twin buried stones (slate cobble beside overlapping dark-veined fieldstone)
  fromAscii(18, 18, [
    '..................',
    '..................',
    '...oooooo.........',
    '..o666666o........',
    '.o66OOOO6Oo.......',
    '.o6OOOOOOOog.ggg..',
    'o6OOOoOOOOggJJJJg.',
    'oOOOOoOOOggJ66JJQg',
    'oOOOOOOOggJJQQQQQg',
    '.oOOOOOggJQQgQQQog',
    '.goOOOOgQQQQQQQoog',
    '..goooogQQQQQQoog.',
    '...gNNNgQQooooog..',
    '....ggggggggggg...',
    '.........ggggg....',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1]])
];

// ============================================================================
// 2. BOULDER (36x24, 4 frames) — Big buried rock obstacle deeper down
// Side-on cross-section geological barrier: chunky multi-faceted planes, overhead lit crest,
// deep diagonal/horizontal rock fractures, shaded belly, and soft ':' soil-contact rim.
// ============================================================================
function buildBoulderFrame(cfg) {
  const W = 36, H = 24;
  const g = makeGrid(W, H);
  const mask = Array.from({ length: H }, () => Array(W).fill(false));
  const normY = Array.from({ length: H }, () => Array(W).fill(0));

  for (let y = 1; y < H - 2; y++) {
    for (let x = 1; x < W - 1; x++) {
      const dx = (x - cfg.cx) / cfg.rx;
      const dy = (y - cfg.cy) / cfg.ry;
      const ang = Math.atan2(dy, dx);
      // Faceted polygonal contour (craggy rock, not a smooth ellipse)
      let rad = 1.0
        + Math.sin(ang * 3 + cfg.s1) * cfg.a3
        + Math.cos(ang * 5 + cfg.s2) * cfg.a5
        + Math.sin(ang * 7 + cfg.s3) * cfg.a7;
      if (cfg.notch && dy < -0.15) {
        const nd = Math.abs(dx - cfg.notch.x);
        if (nd < cfg.notch.w) rad -= (1 - nd / cfg.notch.w) * cfg.notch.d;
      }
      if (cfg.flatBottom && dy > 0.35) {
        rad -= (dy - 0.35) * cfg.flatBottom;
      }
      const dist = Math.hypot(dx, dy);
      if (dist <= rad) {
        mask[y][x] = true;
        normY[y][x] = dy / (rad || 1);
      }
    }
  }

  // Palette ramp per geological style
  const p = cfg.warm
    ? { hi: '6', top: 'J', mid1: 'Q', mid2: 'O', shade: 'o', deep: 'g', out: 'k', deepOut: 'N' }
    : { hi: '6', top: '6', mid1: 'O', mid2: 'O', shade: 'o', deep: 'g', out: 'N', deepOut: 'k' };

  for (let y = 1; y < H - 2; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (!mask[y][x]) continue;
      const isTopEdge = !mask[y - 1][x];
      const isBotEdge = !mask[y + 1][x];
      const isSideEdge = !mask[y][x - 1] || !mask[y][x + 1];

      if (isBotEdge) {
        g[y][x] = p.deepOut;
        continue;
      }
      if (isTopEdge) {
        g[y][x] = cfg.warm ? 'g' : 'o';
        continue;
      }
      if (isSideEdge) {
        g[y][x] = normY[y][x] > 0.15 ? p.out : p.deep;
        continue;
      }

      // Overhead lighting + faceted geological planes
      const ny = normY[y][x];
      const strataBand = Math.sin(y * cfg.bandFreq + x * cfg.bandSlope + cfg.s1);
      const facet = Math.sin(x * 0.28 + y * 0.22 + cfg.s2);
      const lit = ny + facet * 0.16 + (cfg.strata ? strataBand * 0.14 : 0);

      if (!mask[y - 2]?.[x] && ny < -0.25) {
        // Crisp sunlit upper bevel right below top outline
        g[y][x] = facet > 0.35 ? '6' : p.top;
      } else if (lit < -0.42) {
        g[y][x] = p.top;
      } else if (lit < -0.05) {
        g[y][x] = facet > 0.2 ? p.mid1 : p.mid2;
      } else if (lit < 0.38) {
        g[y][x] = strataBand < -0.55 ? p.deep : p.shade;
      } else if (lit < 0.68) {
        g[y][x] = p.deep;
      } else {
        g[y][x] = p.out;
      }
    }
  }

  // Hand-placed geological fissures / cleavage cracks (dark groove + subtle top-lit lip)
  for (const crack of cfg.cracks || []) {
    for (const [cx, cy] of crack) {
      if (mask[cy]?.[cx]) {
        g[cy][cx] = 'g';
        if (mask[cy + 1]?.[cx] && normY[cy + 1][cx] > 0.25) g[cy][cx] = 'N';
        if (mask[cy - 1]?.[cx] && !['g', 'N', 'k', 'o'].includes(g[cy - 1][cx])) {
          g[cy - 1][cx] = cfg.warm ? 'J' : '6';
        }
      }
    }
  }

  // Optional mineral / quartz vein or highlight flecks
  for (const [vx, vy, ch] of cfg.veins || []) {
    if (mask[vy]?.[vx]) g[vy][vx] = ch;
  }

  // Soft translucent ':' soil-embedding seam hugging sides and underside
  const src = g.map(r => [...r]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (src[y][x] === '.' || src[y][x] === ':') continue;
      const ny = normY[y][x];
      const offs = ny > -0.1 ? [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]] : [[0, 1]];
      for (const [dx, dy] of offs) {
        const nx = x + dx, ny2 = y + dy;
        if (nx >= 0 && nx < W && ny2 >= 0 && ny2 < H && g[ny2][nx] === '.') {
          g[ny2][nx] = ':';
        }
      }
    }
  }
  return toStrings(g);
}

const BOULDER_FRAMES = [
  // Frame 0: Massive domed cool granite boulder with bold diagonal cleavage fissure
  buildBoulderFrame({
    cx: 17.5, cy: 11.8, rx: 14.8, ry: 9.2,
    s1: 0.4, s2: 1.9, s3: 0.7, a3: 0.08, a5: 0.06, a7: 0.03,
    flatBottom: 0.18, bandFreq: 0.45, bandSlope: 0.12, strata: false, warm: false,
    cracks: [
      [[11, 7], [12, 8], [13, 9], [14, 10], [15, 11], [15, 12], [16, 13], [17, 14], [18, 15]],
      [[22, 10], [23, 11], [24, 11], [25, 12], [26, 13]]
    ],
    veins: [
      [14, 5, 'w'], [15, 5, '6'], [21, 6, 'J'], [22, 6, 'J'], [8, 11, '6']
    ]
  }),

  // Frame 1: Stratified wide slate boulder with horizontal rock ledges & diagonal pale quartz vein
  buildBoulderFrame({
    cx: 17.5, cy: 12.2, rx: 15.4, ry: 8.4,
    s1: 2.1, s2: 0.6, s3: 2.8, a3: 0.07, a5: 0.07, a7: 0.04,
    flatBottom: 0.25, bandFreq: 1.05, bandSlope: 0.06, strata: true, warm: false,
    cracks: [
      [[6, 11], [7, 11], [8, 11], [9, 12], [10, 12], [11, 12], [12, 12], [13, 12]],
      [[19, 14], [20, 14], [21, 14], [22, 13], [23, 13], [24, 13], [25, 13], [26, 14], [27, 14]]
    ],
    veins: [
      [12, 6, 'w'], [13, 7, '6'], [14, 8, 'w'], [15, 9, '6'], [16, 10, '6'], [17, 11, 'J'], [18, 12, '6']
    ]
  }),

  // Frame 2: Craggy twin-ridged limestone/granite boulder with deep central V-notch
  buildBoulderFrame({
    cx: 17.5, cy: 12.0, rx: 15.0, ry: 9.0,
    s1: 4.0, s2: 2.8, s3: 1.4, a3: 0.09, a5: 0.06, a7: 0.03,
    notch: { x: 0.05, w: 0.32, d: 0.34 },
    flatBottom: 0.14, bandFreq: 0.65, bandSlope: -0.08, strata: true, warm: true,
    cracks: [
      [[18, 8], [18, 9], [18, 10], [17, 11], [17, 12], [16, 13], [16, 14], [15, 15]],
      [[9, 12], [10, 13], [11, 13], [12, 14]]
    ],
    veins: [
      [10, 6, '6'], [11, 6, 'w'], [24, 6, '6'], [25, 7, 'J'], [26, 7, '6']
    ]
  }),

  // Frame 3: Heavy blocky undercut bedrock slab with stepped top shelf
  buildBoulderFrame({
    cx: 17.8, cy: 11.6, rx: 14.6, ry: 9.3,
    s1: 5.2, s2: 4.1, s3: 0.2, a3: 0.10, a5: 0.05, a7: 0.04,
    flatBottom: 0.28, bandFreq: 0.52, bandSlope: -0.14, strata: false, warm: false,
    cracks: [
      [[13, 6], [13, 7], [14, 8], [14, 9], [13, 10], [12, 11], [11, 12]],
      [[20, 9], [21, 10], [22, 11], [23, 12], [23, 13], [24, 14], [24, 15]]
    ],
    veins: [
      [18, 5, 'w'], [19, 5, '6'], [20, 5, '6'], [9, 9, '6'], [26, 9, 'J']
    ]
  })
];

// ============================================================================
// 3. FOSSIL (18x18, 4 frames) — Ancient discoveries preserved in dark shale matrix
// Dark slate/shale nodule frames the bright ivory-parchment fossil so it pops cleanly
// against pale desert sand, warm forest clay, AND dark jungle humus.
// f0: Ammonite spiral | f1: Fossil spine & ribs | f2: Fossil fern frond | f3: Trilobite
// ============================================================================
const FOSSIL_FRAMES = [
  // Frame 0: Ammonite spiral shell — crisp coiled ivory-ochre ribbed spiral in dark shale nodule
  fromAscii(18, 18, [
    '..................',
    '.....gggggg.......',
    '...ggo6ee6ogg.....',
    '..go6ewePepeog....',
    '.go6ewPkkPpeOog...',
    '.goeePkepkPeeog...',
    'go6ePkePkPkepeog..',
    'goepPkPkekPepeog..',
    'goepPkePkkPeeOog..',
    'go6ePkPeePpeOog...',
    '.goepPPkkkPeOog...',
    '.gooepPeePpeog....',
    '..ggooeeeeoog.....',
    '...ggooooooNg.....',
    '.....ggggNNg......',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1]]),

  // Frame 1: Fossilized small fish/animal skeleton — crisp curved spine, 4 arched ribs & tiny skull
  fromAscii(18, 18, [
    '..................',
    '..................',
    '....gggggggg......',
    '..ggoOOOOOOogg....',
    '.goOggggggggOOog..',
    '.goOgweegggggOog..',
    'goOggwekegpegOog..',
    'goOgggeepggpggog..',
    'goOgggegeggeggog..',
    'goOggpggpgeggpog..',
    '.goOggggpeggpggo..',
    '.goOOggggpggpggo..',
    '..gooOggggppgoog..',
    '...ggooooooNNg....',
    '.....ggggggNg.....',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1]]),

  // Frame 2: Fossil fern frond — symmetrical feathery mineralized pinnules along a central stem
  fromAscii(18, 18, [
    '..................',
    '......gggggg......',
    '....ggoO66Oog.....',
    '...goOOggwggOg....',
    '..goOggepkeggOg...',
    '.goOgggpPkPgggOg..',
    '.goOgepggkggpeOg..',
    'goOggPggpkpggPgOg.',
    'goOgeppggkggppeOg.',
    'goOggPggpkpggPgOg.',
    '.goOgepggkggpeOg..',
    '.goOOggggkggggOg..',
    '..gooOOggkggOog...',
    '...ggooooooNNg....',
    '.....ggggNNg......',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1]]),

  // Frame 3: Trilobite — smooth semicircular cephalon head shield + horizontal segmented 3-lobe thorax
  fromAscii(18, 18, [
    '..................',
    '.....gggggg.......',
    '...ggoOOOOogg.....',
    '..goOggweegOog....',
    '.goOggeweeeegog...',
    '.goOgekgwegkeog...',
    'goOggpPeeeePpggo..',
    'goOggggkkkkggggo..',
    'goOgppgkeeekgppo..',
    'goOgPPgkkkkkgPPo..',
    '.goOgpgkeeekgpgo..',
    '.goOggPgkkkggPgo..',
    '..gooOggpepgOog...',
    '...ggoOOOOooNg....',
    '.....ggggNNNg.....',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1]])
];

// ============================================================================
// 4. ROOT_MASS (24x24, 4 frames) — Tangle of thick tree roots in cross-section
// Slow to dig; braces ceiling against cave-ins. Organic gnarled woody roots descending from
// above and weaving horizontally across the soil (NOT radial starbursts!) with a couple of
// pale sliced cross-section wood faces so they read clearly on dark humus, brown loam & sand.
// ============================================================================
function buildRootMassFrame(cfg) {
  const W = 24, H = 24;
  const g = makeGrid(W, H);
  const rootMap = Array.from({ length: H }, () => Array(W).fill(null));

  // Rasterize each thick curving root strand (back to front so woven roots overlap naturally)
  for (let idx = 0; idx < cfg.strands.length; idx++) {
    const st = cfg.strands[idx];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      let px, py;
      if (st.pts.length === 4) {
        const [p0, p1, p2, p3] = st.pts;
        px = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
        py = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
      } else {
        const [p0, p1, p2] = st.pts;
        px = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0];
        py = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
      }
      const rad = st.r0 * (1 - t) + st.r1 * t;
      const x0 = Math.max(0, Math.floor(px - rad - 1));
      const x1 = Math.min(W - 1, Math.ceil(px + rad + 1));
      const y0 = Math.max(0, Math.floor(py - rad - 1));
      const y1 = Math.min(H - 1, Math.ceil(py + rad + 1));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const d = Math.hypot(x - px, y - py);
          if (d <= rad) {
            const ny = (y - py) / (rad || 1);
            rootMap[y][x] = { idx, ny, d: d / (rad || 1), t, rad };
          }
        }
      }
    }
  }

  // Shade gnarled woody bark: warm sunlit top edges, rich bark midtones, dark underside & seams
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const cell = rootMap[y][x];
      if (!cell) continue;
      const isOuter = !rootMap[y - 1]?.[x] || !rootMap[y + 1]?.[x] || !rootMap[y]?.[x - 1] || !rootMap[y]?.[x + 1];
      const isStrandSeam =
        (rootMap[y - 1]?.[x] && rootMap[y - 1][x].idx !== cell.idx) ||
        (rootMap[y + 1]?.[x] && rootMap[y + 1][x].idx !== cell.idx);

      if (isOuter) {
        g[y][x] = cell.ny < -0.25 ? 'd' : 'k';
        continue;
      }
      if (isStrandSeam && cell.ny > 0.20) {
        g[y][x] = 'k';
        continue;
      }

      const grain = Math.sin(x * 0.85 + y * 0.55 + cell.idx * 2.3);
      if (cell.ny < -0.30) {
        g[y][x] = grain > 0.20 ? 't' : 'S';
      } else if (cell.ny < 0.12) {
        g[y][x] = grain > 0.30 ? 'S' : grain < -0.45 ? 'b' : 's';
      } else if (cell.ny < 0.55) {
        g[y][x] = grain < -0.35 ? 'd' : 'D';
      } else {
        g[y][x] = 'd';
      }
    }
  }

  // Cut cross-section root ends (pale creamy-tan heartwood pith inside a crisp dark bark ring)
  for (const [cx, cy, r] of cfg.cuts || []) {
    const ri = Math.ceil(r + 1);
    for (let dy = -ri; dy <= ri; dy++) {
      for (let dx = -ri; dx <= ri; dx++) {
        const d = Math.hypot(dx, dy);
        const px = cx + dx, py = cy + dy;
        if (px < 0 || px >= W || py < 0 || py >= H) continue;
        if (d <= r - 0.85) {
          g[py][px] = d < 0.75 ? 'P' : dy < 0 ? 'e' : 'p';
        } else if (d <= r + 0.15) {
          g[py][px] = dy < 0 ? 'S' : 'D';
        } else if (d <= r + 0.85) {
          g[py][px] = 'k';
        }
      }
    }
  }

  // Soft ':' soil shadow tucked under overhanging roots
  const src = g.map(r => [...r]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (src[y][x] === '.' || src[y][x] === ':') continue;
      for (const [dx, dy] of [[0, 1], [0, 2], [-1, 1], [1, 1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < W && ny >= 0 && ny < H && g[ny][nx] === '.') {
          g[ny][nx] = ':';
        }
      }
    }
  }

  return toStrings(g);
}

const ROOT_MASS_FRAMES = [
  // Frame 0: Thick horizontal matted root arch descending from upper-left & branching into tangled ceiling-braces
  buildRootMassFrame({
    strands: [
      { pts: [[1, 12], [7, 15], [15, 13], [22, 16]], r0: 1.8, r1: 1.3 },
      { pts: [[15, 2], [14, 8], [18, 12], [22, 10]], r0: 2.3, r1: 1.6 },
      { pts: [[6, 1], [8, 7], [13, 9], [22, 7]], r0: 2.9, r1: 1.7 },
      { pts: [[7, 6], [4, 11], [2, 16], [5, 21]], r0: 2.2, r1: 1.1 },
      { pts: [[12, 9], [11, 15], [15, 19], [19, 21]], r0: 1.9, r1: 1.1 },
      { pts: [[1, 7], [6, 9], [14, 11], [21, 14]], r0: 1.9, r1: 1.5 }
    ],
    cuts: [[8, 9, 1.9], [17, 11, 1.6]]
  }),

  // Frame 1: Braided horizontal timber-like root mat spanning side-to-side with hanging fine rootlets
  buildRootMassFrame({
    strands: [
      { pts: [[1, 14], [8, 11], [16, 15], [22, 12]], r0: 2.0, r1: 1.7 },
      { pts: [[1, 6], [9, 9], [16, 6], [22, 9]], r0: 2.4, r1: 2.0 },
      { pts: [[5, 10], [4, 15], [6, 20]], r0: 1.5, r1: 1.0 },
      { pts: [[16, 12], [17, 17], [14, 21]], r0: 1.6, r1: 1.0 },
      { pts: [[1, 10], [7, 7], [15, 11], [22, 8]], r0: 2.3, r1: 1.9 },
      { pts: [[9, 12], [10, 17], [8, 21]], r0: 1.5, r1: 1.0 }
    ],
    cuts: [[11, 9, 2.0], [18, 11, 1.5]]
  }),

  // Frame 2: Heavy descending trunk-root fork sweeping left and right with gnarled horizontal weave
  buildRootMassFrame({
    strands: [
      { pts: [[2, 15], [9, 13], [16, 15], [22, 13]], r0: 1.6, r1: 1.5 },
      { pts: [[12, 1], [10, 8], [5, 11], [1, 9]], r0: 3.0, r1: 1.8 },
      { pts: [[12, 2], [15, 8], [19, 10], [22, 7]], r0: 2.8, r1: 1.8 },
      { pts: [[9, 9], [7, 15], [4, 20]], r0: 1.9, r1: 1.1 },
      { pts: [[14, 9], [17, 15], [20, 20]], r0: 1.8, r1: 1.1 },
      { pts: [[3, 12], [12, 10], [21, 12]], r0: 1.8, r1: 1.6 }
    ],
    cuts: [[12, 8, 2.1], [6, 12, 1.4], [18, 11, 1.4]]
  }),

  // Frame 3: Sweeping arched root tangle plunging from upper-right and lacing leftward across ceiling
  buildRootMassFrame({
    strands: [
      { pts: [[1, 13], [8, 10], [15, 13], [22, 15]], r0: 1.8, r1: 1.5 },
      { pts: [[17, 1], [15, 7], [9, 9], [1, 7]], r0: 2.9, r1: 1.7 },
      { pts: [[8, 2], [9, 8], [4, 13], [2, 18]], r0: 2.2, r1: 1.2 },
      { pts: [[16, 8], [19, 13], [18, 20]], r0: 2.0, r1: 1.1 },
      { pts: [[11, 9], [12, 15], [10, 21]], r0: 1.7, r1: 1.0 },
      { pts: [[2, 10], [11, 12], [22, 9]], r0: 2.0, r1: 1.7 }
    ],
    cuts: [[14, 9, 2.0], [7, 10, 1.5]]
  })
];

// ============================================================================
// 5. GRUB (12x12, 4 frames) — Plump pale C-shaped beetle grub (tasty find -> meat!)
// Twice the size of ant larva (12x12 vs 6x6), immediately distinct from brood (egg/larva/pupa):
//   - Glossy chestnut-amber beetle-grub head capsule ('d'/'R'/'a'/'h') with tiny dark jaws
//   - Three tiny stubby amber legs ('d'/'a') tucked inside the C curve behind the head
//   - Plump, juicy segmented warm ivory-peach body ('w'/'e'/'l'/'9' with 'P'/'p' segment folds)
//   - Soft swollen raster tail sac ('9'/'p'/'J') + subtle ':' earthen pocket around the grub
// 4 smooth wriggle/curl variations so it works both as static variety AND as a gentle 2fps idle!
// ============================================================================
const GRUB_FRAMES = [
  // Frame 0: Plump curled C-shape, head upper-right, glossy dorsal highlight, tucked stubby legs
  fromAscii(12, 12, [
    '............',
    '...kkkkk....',
    '..kewwepk...',
    '.keelwPPRk..',
    '.kwellpRahk.',
    '.kPllpddRk..',
    '.kPllePa.d..',
    '.k9Pllpad...',
    '..k9Ppepk...',
    '..kJ9p9lPk..',
    '...kk99kk...',
    '.....kkk....'
  ], [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]]),

  // Frame 1: Gentle wriggle — head nods 1px inward, plump back arches slightly higher
  fromAscii(12, 12, [
    '...kkkk.....',
    '..kewwek....',
    '.keelwPkk...',
    '.kwellPRhk..',
    '.kPllpdRak..',
    '.kPllpadk...',
    '.k9Plle.d...',
    '.k9Pllpk....',
    '..k9Ppepk...',
    '..kJ9p9lPk..',
    '...kk99kk...',
    '.....kkk....'
  ], [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]]),

  // Frame 2: Slightly uncurled stretch — tail shifts 1px right, legs flex slightly
  fromAscii(12, 12, [
    '............',
    '...kkkkk....',
    '..kewwePk...',
    '.keelwPRhk..',
    '.kwellpRak..',
    '.kPllpddk...',
    '.kPllepad...',
    '.k9Pllpk....',
    '..k9Ppppkk..',
    '...kJ9p9lPk.',
    '....kk99kk..',
    '......kkk...'
  ], [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]]),

  // Frame 3: Tight cozy curl — tail tucked closer to jaws, juicy segmented ridge catching light
  fromAscii(12, 12, [
    '............',
    '....kkkk....',
    '..kewwepk...',
    '.keelwPPRk..',
    '.kwellpRahk.',
    '.kPllpddRk..',
    '.k9Pllepd...',
    '.k9Pllpkk...',
    '..kJ9pPlk...',
    '..kJ999lPk..',
    '...kkk9kk...',
    '.....kkk....'
  ], [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]])
];

// ============================================================================
// 6. CLAY (18x18, 4 frames) — Smooth grey-blue clay lens in cross-section
// Slow to dig; holds water (puddles pool above it). Naturalistic muted grey-blue lenticular
// seams blending cool slate-grey ('o'/'O'/'6') with blue-slate ('n'/'i'/'I'/'V') and a subtle
// slick damp top glint ('j') — earthy & silky smooth, never bright sky-blue jelly!
// ============================================================================
const CLAY_FRAMES = [
  // Frame 0: Classic smooth saucer-shaped grey-blue clay lens (water-holding basin dip on top)
  fromAscii(18, 18, [
    '..................',
    '..................',
    '..................',
    '..................',
    '..................',
    '..VV..........VV..',
    '.V6IVV66j66VVI6V..',
    'VOII66O66O66IIOV..',
    'VOOIIIIOOIIIIOOV..',
    'VoOIIIIIIIIIIOoV..',
    '.VooiIIIIIIiooV...',
    '..VooiiIIiiooV....',
    '...VnniiiinnV.....',
    '.....VVnnVV.......',
    '..................',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1]]),

  // Frame 1: Gently undulating tilted grey-blue clay vein with smooth laminar bands
  fromAscii(18, 18, [
    '..................',
    '..................',
    '..................',
    '..................',
    '.........VVVV.....',
    '......VV66j6VV....',
    '...VV66OO66OIIV...',
    '.VV6j6OIIIIIIOiV..',
    'VOIIOOIIIIIIIIoV..',
    'VOOIIIIIIIiiiooV..',
    'VoOIIIIiiiiiinV...',
    '.VooiiiiiinnVV....',
    '..VVnnnnnVVV......',
    '..................',
    '..................',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1]]),

  // Frame 2: Plump smooth grey-blue clay pocket with subtle slick damp top crest & slate belly
  fromAscii(18, 18, [
    '..................',
    '..................',
    '..................',
    '..................',
    '.....VVVVVVVV.....',
    '...VV666j666VV....',
    '..V6O66OOOO66OV...',
    '.VOOIIIIIIIIIOOV..',
    'VOIIIIIOOIIIIIOV..',
    'VOOIIIIIIIIIIOOV..',
    'VoOIIIIIIIIIIOoV..',
    '.VooiIIIIIIiooV...',
    '..VooiiIIiiooV....',
    '...VnniiiinnV.....',
    '.....VVnnVV.......',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1]]),

  // Frame 3: Double laminar grey-blue clay seam (upper smooth basin lens over lower ribbon)
  fromAscii(18, 18, [
    '..................',
    '..................',
    '..................',
    '..................',
    '...VVVV....VVVV...',
    '.VV66j66OO66j6VV..',
    'VOIIOOOOOOOOIIOV..',
    'VoOIIIIOOIIIIOoV..',
    '.VooiiIIIIiiooV...',
    '..VVnniiiinnVV....',
    '.....VVVVVVVV.....',
    '...VV66j666OVV....',
    '..VOIIIIIIIOOV....',
    '...VooiiiiioV.....',
    '.....VVnnVV.......',
    '..................',
    '..................',
    '..................'
  ], [[0, 1], [-1, 1], [1, 1]])
];

const UNDERGROUND_SPRITES = {
  buried_stone: { w: 18, h: 18, frames: BURIED_STONE_FRAMES },
  boulder: { w: 36, h: 24, frames: BOULDER_FRAMES },
  fossil: { w: 18, h: 18, frames: FOSSIL_FRAMES },
  root_mass: { w: 24, h: 24, frames: ROOT_MASS_FRAMES },
  grub: { w: 12, h: 12, frames: GRUB_FRAMES },
  clay: { w: 18, h: 18, frames: CLAY_FRAMES }
};

module.exports = { UNDERGROUND_SPRITES };
