// Hand-crafted res-2 directional sprites (19 sprites: 11 v3 + 5 v4 + 3 v7 honeypot castes,
// each with 4-frame gait in "e" and "se", plus 2-frame symmetric "idle" & "idle_se" resting poses).
// Every sprite has:
// - Crisp dark outline + glossy/warm center-line highlight stripe (rotation-invariant)
// - Solid filled bodies with zero enclosed see-through holes
// - Matched pixel mass and part proportions between "e" and "se" (~95-105%)
// - 3 clearly bent legs per side (4 per side for spider) + elbowed antennae (pedipalps for spider)
// - True 4-frame gait (f2 = mirror of f0; f1 & f3 = neutral passing poses)

function makeGrid(w, h) {
  return Array.from({ length: h }, () => Array(w).fill('.'));
}

function toStrings(g) {
  return g.map(r => r.join(''));
}

function flipV(g) {
  return [...g].reverse().map(r => [...r]);
}

function transpose(g) {
  const h = g.length, w = g[0].length;
  const out = makeGrid(h, w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) out[x][y] = g[y][x];
  }
  return out;
}

function plot(g, x, y, ch) {
  if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = ch;
}

function plotPts(g, pts, ch) {
  for (const pt of pts) {
    if (pt.length === 3) plot(g, pt[0], pt[1], pt[2]);
    else plot(g, pt[0], pt[1], ch);
  }
}

function mirrorPtsV(pts, h) {
  return pts.map(p => (p.length === 3 ? [p[0], h - 1 - p[1], p[2]] : [p[0], h - 1 - p[1]]));
}

function mirrorPtsD(pts) {
  return pts.map(p => (p.length === 3 ? [p[1], p[0], p[2]] : [p[1], p[0]]));
}

function bodyFromTopHalf(w, h, topRows) {
  const g = makeGrid(w, h);
  for (let y = 0; y < topRows.length; y++) {
    const r = topRows[y];
    for (let x = 0; x < w; x++) {
      const ch = r[x];
      if (ch && ch !== '.') {
        g[y][x] = ch;
        g[h - 1 - y][x] = ch;
      }
    }
  }
  return g;
}

function remapGrid(g, map) {
  return g.map(r => r.map(ch => map[ch] || ch));
}

function remapPts(obj, map) {
  for (const k of Object.keys(obj)) {
    if (Array.isArray(obj[k])) {
      obj[k] = obj[k].map(p => (p.length === 3 ? [p[0], p[1], map[p[2]] || p[2]] : p));
    } else if (typeof obj[k] === 'object') remapPts(obj[k], map);
  }
}

// Build a clean diagonal-symmetric SE body from geometric anatomical lobes along diagonal u=(x+y)/sqrt(2), v=(x-y)/sqrt(2).
// Guarantees exact same part lengths/widths as E and crisp 1-px outline with solid filled interior.
function buildDiagBody(size, parts, outlineCh, shadeFn) {
  const g = makeGrid(size, size);
  const c = (size - 1) / 2;
  const invS = Math.SQRT1_2;
  const inside = (x, y) => {
    const dx = x - c, dy = y - c;
    const u = (dx + dy) * invS;
    const v = (dx - dy) * invS;
    for (const p of parts) {
      const du = (u - p.u0) / p.ru;
      const dv = v / p.rv;
      const shape = p.box
        ? Math.max(Math.abs(du), Math.abs(dv)) <= 1.0 && (Math.abs(du) + Math.abs(dv) <= 1.85)
        : (du * du + dv * dv <= 1.0);
      if (shape) return { part: p.name, u, v, du, dv };
    }
    return null;
  };
  const info = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => inside(x, y)));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const it = info[y][x];
      if (!it) continue;
      // 4-neighbor outer boundary gets crisp 1px outline (except thin waist/neck links that stay shaded)
      const isEdge = !info[y - 1]?.[x] || !info[y + 1]?.[x] || !info[y]?.[x - 1] || !info[y]?.[x + 1];
      if (isEdge && !it.part.startsWith('link')) {
        g[y][x] = outlineCh;
      } else {
        g[y][x] = shadeFn(it, x, y, isEdge);
      }
    }
  }
  return g;
}

// Assemble a 4-frame tripod-gait animation for an "e" sprite
function buildTripodE(w, h, bodyGrid, legs, ant, legCol = 'k', antCol = 'k', overlayFn = null) {
  const render = (topLegs, botLegs, topAnt, botAnt, frameIdx) => {
    const g = makeGrid(w, h);
    for (const pts of topLegs) plotPts(g, pts, legCol);
    for (const pts of botLegs) plotPts(g, mirrorPtsV(pts, h), legCol);
    plotPts(g, topAnt, antCol);
    plotPts(g, mirrorPtsV(botAnt, h), antCol);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (bodyGrid[y][x] !== '.') g[y][x] = bodyGrid[y][x];
      }
    }
    if (overlayFn) overlayFn(g, frameIdx);
    return g;
  };
  const f0 = render(
    [legs.back.fwd, legs.middle.bck, legs.front.fwd],
    [legs.back.bck, legs.middle.fwd, legs.front.bck],
    ant.a, ant.b, 0
  );
  const f1 = render(
    [legs.back.mid, legs.middle.mid, legs.front.mid],
    [legs.back.mid, legs.middle.mid, legs.front.mid],
    ant.b, ant.a, 1
  );
  const f2 = overlayFn
    ? render(
        [legs.back.bck, legs.middle.fwd, legs.front.bck],
        [legs.back.fwd, legs.middle.bck, legs.front.fwd],
        ant.b, ant.a, 2
      )
    : flipV(f0);
  const f3 = overlayFn
    ? render(
        [legs.back.mid, legs.middle.mid, legs.front.mid],
        [legs.back.mid, legs.middle.mid, legs.front.mid],
        ant.a, ant.b, 3
      )
    : flipV(f1);
  return [f0, f1, f2, f3].map(toStrings);
}

// Assemble a 4-frame tripod-gait animation for an "se" sprite (upper-right x > y is LEFT side)
function buildTripodSE(size, bodyGrid, legs, ant, legCol = 'k', antCol = 'k', overlayFn = null) {
  const render = (leftLegs, rightLegs, leftAnt, rightAnt, frameIdx) => {
    const g = makeGrid(size, size);
    for (const pts of leftLegs) plotPts(g, pts, legCol);
    for (const pts of rightLegs) plotPts(g, mirrorPtsD(pts), legCol);
    plotPts(g, leftAnt, antCol);
    plotPts(g, mirrorPtsD(rightAnt), antCol);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (bodyGrid[y][x] !== '.') g[y][x] = bodyGrid[y][x];
      }
    }
    if (overlayFn) overlayFn(g, frameIdx);
    return g;
  };
  const f0 = render(
    [legs.back.fwd, legs.middle.bck, legs.front.fwd],
    [legs.back.bck, legs.middle.fwd, legs.front.bck],
    ant.a, ant.b, 0
  );
  const f1 = render(
    [legs.back.mid, legs.middle.mid, legs.front.mid],
    [legs.back.mid, legs.middle.mid, legs.front.mid],
    ant.b, ant.a, 1
  );
  const f2 = overlayFn
    ? render(
        [legs.back.bck, legs.middle.fwd, legs.front.bck],
        [legs.back.fwd, legs.middle.bck, legs.front.fwd],
        ant.b, ant.a, 2
      )
    : transpose(f0);
  const f3 = overlayFn
    ? render(
        [legs.back.mid, legs.middle.mid, legs.front.mid],
        [legs.back.mid, legs.middle.mid, legs.front.mid],
        ant.a, ant.b, 3
      )
    : transpose(f1);
  return [f0, f1, f2, f3].map(toStrings);
}

// Assemble a 2-frame symmetric idle pose for an "e" ant sprite (symmetric mid legs, subtle antenna twitch on frame 2)
function buildIdleE(w, h, bodyGrid, legs, ant, legCol = 'k', antCol = 'k', overlayFn = null) {
  const render = (topAnt, botAnt, frameIdx) => {
    const g = makeGrid(w, h);
    for (const pts of [legs.back.mid, legs.middle.mid, legs.front.mid]) {
      plotPts(g, pts, legCol);
      plotPts(g, mirrorPtsV(pts, h), legCol);
    }
    plotPts(g, topAnt, antCol);
    plotPts(g, mirrorPtsV(botAnt, h), antCol);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (bodyGrid[y][x] !== '.') g[y][x] = bodyGrid[y][x];
      }
    }
    if (overlayFn) overlayFn(g, frameIdx);
    return g;
  };
  return [render(ant.a, ant.a, 0), render(ant.b, ant.b, 0)].map(toStrings);
}

// Assemble a 2-frame symmetric idle pose for an "se" ant sprite (symmetric mid legs, subtle antenna twitch on frame 2)
function buildIdleSE(size, bodyGrid, legs, ant, legCol = 'k', antCol = 'k', overlayFn = null) {
  const render = (leftAnt, rightAnt, frameIdx) => {
    const g = makeGrid(size, size);
    for (const pts of [legs.back.mid, legs.middle.mid, legs.front.mid]) {
      plotPts(g, pts, legCol);
      plotPts(g, mirrorPtsD(pts), legCol);
    }
    plotPts(g, leftAnt, antCol);
    plotPts(g, mirrorPtsD(rightAnt), antCol);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (bodyGrid[y][x] !== '.') g[y][x] = bodyGrid[y][x];
      }
    }
    if (overlayFn) overlayFn(g, frameIdx);
    return g;
  };
  return [render(ant.a, ant.a, 0), render(ant.b, ant.b, 0)].map(toStrings);
}

// Assemble a 4-frame alternating 8-leg tetrapod gait + 2-frame idle for an "e" spider sprite
function buildSpiderE(w, h, bodyGrid, legs, palps) {
  const render = (topLegs, botLegs, topPalp, botPalp) => {
    const g = makeGrid(w, h);
    for (const pts of topLegs) plotPts(g, pts, 'k');
    for (const pts of botLegs) plotPts(g, mirrorPtsV(pts, h), 'k');
    plotPts(g, topPalp, 'k');
    plotPts(g, mirrorPtsV(botPalp, h), 'k');
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (bodyGrid[y][x] !== '.') g[y][x] = bodyGrid[y][x];
      }
    }
    return g;
  };
  // Set A: L1, R2, L3, R4 forward; Set B: R1, L2, R3, L4 forward
  const f0 = render(
    [legs.l4.bck, legs.l3.fwd, legs.l2.bck, legs.l1.fwd],
    [legs.l4.fwd, legs.l3.bck, legs.l2.fwd, legs.l1.bck],
    palps.a, palps.b
  );
  const f1 = render(
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    palps.b, palps.a
  );
  const f2 = flipV(f0);
  const f3 = flipV(f1);
  const idle0 = render(
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    palps.a, palps.a
  );
  const idle1 = render(
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    palps.b, palps.b
  );
  return {
    walk: [f0, f1, f2, f3].map(toStrings),
    idle: [idle0, idle1].map(toStrings)
  };
}

// Assemble a 4-frame alternating 8-leg tetrapod gait + 2-frame idle for an "se" spider sprite
function buildSpiderSE(size, bodyGrid, legs, palps) {
  const render = (leftLegs, rightLegs, leftPalp, rightPalp) => {
    const g = makeGrid(size, size);
    for (const pts of leftLegs) plotPts(g, pts, 'k');
    for (const pts of rightLegs) plotPts(g, mirrorPtsD(pts), 'k');
    plotPts(g, leftPalp, 'k');
    plotPts(g, mirrorPtsD(rightPalp), 'k');
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (bodyGrid[y][x] !== '.') g[y][x] = bodyGrid[y][x];
      }
    }
    return g;
  };
  const f0 = render(
    [legs.l4.bck, legs.l3.fwd, legs.l2.bck, legs.l1.fwd],
    [legs.l4.fwd, legs.l3.bck, legs.l2.fwd, legs.l1.bck],
    palps.a, palps.b
  );
  const f1 = render(
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    palps.b, palps.a
  );
  const f2 = transpose(f0);
  const f3 = transpose(f1);
  const idle0 = render(
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    palps.a, palps.a
  );
  const idle1 = render(
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    [legs.l4.mid, legs.l3.mid, legs.l2.mid, legs.l1.mid],
    palps.b, palps.b
  );
  return {
    walk: [f0, f1, f2, f3].map(toStrings),
    idle: [idle0, idle1].map(toStrings)
  };
}

// ============================================================================
// 1. WORKER (18x18) — Harvester Minor Worker
// ============================================================================
const workerBodyE = bodyFromTopHalf(18, 18, [
  '..................', // 0
  '..................', // 1
  '..................', // 2
  '..................', // 3
  '..................', // 4
  '..................', // 5
  '.kkkk........kk...', // 6  gaster x=1..4, head x=13..14
  'kdbbdk.kkkk.kdbk..', // 7  gaster x=0..5, thorax x=7..10, head x=12..15
  'kbaahddbaabdbahdk.'  // 8  centerline sheen: a,h; pinched petiole at x=6; neck at x=11
]);

const workerLegsE = {
  back: {
    fwd: [[7,6,'d'], [6,5,'k'], [5,4,'k'], [4,3,'k'], [3,2,'k']],
    mid: [[7,6,'d'], [6,5,'k'], [4,4,'k'], [3,3,'k'], [2,2,'k']],
    bck: [[7,6,'d'], [5,5,'k'], [4,4,'k'], [2,3,'k'], [1,2,'k']]
  },
  middle: {
    fwd: [[9,6,'d'], [9,5,'k'], [10,4,'k'], [10,3,'k'], [11,1,'k']],
    mid: [[8,6,'d'], [8,5,'k'], [9,4,'k'], [9,3,'k'], [9,1,'k']],
    bck: [[8,6,'d'], [8,5,'k'], [8,4,'k'], [7,3,'k'], [6,1,'k']]
  },
  front: {
    fwd: [[10,6,'d'], [11,5,'k'], [12,4,'k'], [13,3,'k'], [14,2,'k']],
    mid: [[10,6,'d'], [11,5,'k'], [12,4,'k'], [12,3,'k'], [13,2,'k']],
    bck: [[10,6,'d'], [10,5,'k'], [11,4,'k'], [12,3,'k'], [12,2,'k']]
  }
};
const workerAntE = {
  a: [[15,6,'d'], [16,5,'k'], [16,4,'k'], [17,5,'k']],
  b: [[15,6,'d'], [16,5,'k'], [17,4,'k'], [17,5,'k']]
};

const workerBodySE = buildDiagBody(18, [
  { name: 'gaster', u0: -5.4, ru: 3.6, rv: 3.3 },
  { name: 'link1', u0: -1.8, ru: 1.0, rv: 0.9 },
  { name: 'thorax', u0: 0.8, ru: 2.5, rv: 2.3 },
  { name: 'link2', u0: 3.4, ru: 0.9, rv: 0.9 },
  { name: 'head', u0: 5.9, ru: 2.6, rv: 2.9 }
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'd';
  if (it.part === 'gaster') return av < 0.75 && Math.abs(it.u + 5.2) < 1.3 ? 'h' : av < 1.2 ? 'a' : av < 2.2 ? 'b' : 'd';
  if (it.part === 'thorax') return av < 1.0 ? 'a' : 'b';
  return av < 0.8 && it.u > 5.4 ? 'h' : av < 1.2 ? 'a' : 'b';
});
// Crisp mandible tip at (15,15)
plot(workerBodySE, 15, 15, 'k');

const workerLegsSE = {
  back: {
    fwd: [[8,6,'d'], [8,4,'k'], [7,3,'k'], [6,2,'k'], [5,1,'k']],
    mid: [[8,6,'d'], [8,4,'k'], [7,2,'k'], [6,1,'k'], [4,1,'k']],
    bck: [[8,6,'d'], [7,4,'k'], [6,2,'k'], [5,1,'k'], [3,0,'k']]
  },
  middle: {
    fwd: [[10,7,'d'], [11,5,'k'], [12,4,'k'], [13,4,'k'], [14,3,'k']],
    mid: [[10,7,'d'], [11,5,'k'], [12,4,'k'], [13,3,'k'], [14,2,'k']],
    bck: [[10,7,'d'], [10,5,'k'], [11,4,'k'], [12,3,'k'], [13,1,'k']]
  },
  front: {
    fwd: [[11,8,'d'], [13,8,'k'], [14,8,'k'], [15,8,'k'], [16,9,'k']],
    mid: [[11,8,'d'], [13,7,'k'], [14,7,'k'], [15,7,'k'], [16,8,'k']],
    bck: [[11,8,'d'], [13,7,'k'], [14,6,'k'], [15,6,'k'], [16,7,'k']]
  }
};
const workerAntSE = {
  a: [[15,12,'d'], [16,12,'k'], [17,13,'k'], [17,14,'k']],
  b: [[15,12,'d'], [16,11,'k'], [17,12,'k'], [17,13,'k']]
};

const workerSprite = {
  w: 18, h: 18,
  e: buildTripodE(18, 18, workerBodyE, workerLegsE, workerAntE, 'k', 'k'),
  se: buildTripodSE(18, workerBodySE, workerLegsSE, workerAntSE, 'k', 'k'),
  idle: buildIdleE(18, 18, workerBodyE, workerLegsE, workerAntE, 'k', 'k'),
  idle_se: buildIdleSE(18, workerBodySE, workerLegsSE, workerAntSE, 'k', 'k')
};

// ============================================================================
// 2. CALLOW (18x18) — Warm pale translucent-looking amber (v1.4 derived from worker)
// ============================================================================
const callowSprite = {
  derive: 'worker',
  remap: { k: 'd', d: 'c', b: 'h', a: 'L', h: 'e' }
};

// ============================================================================
// 3. LEAFCUTTER WORKER (18x18) — Matte mahogany, visible THORAX SPINES, wide heart head, long legs
// ============================================================================
const leafBodyE = bodyFromTopHalf(18, 18, [
  '..................', // 0
  '..................', // 1
  '..................', // 2
  '..................', // 3
  '..................', // 4
  '............kk....', // 5  notched wide heart-shaped head lobe
  '..kkk.v.v..kUuk...', // 6  CRISP THORAX SPINES (v) sticking up at x=6 & x=8!
  '.kuUukkkkk.kuUuk..', // 7  compact round gaster x=1..5, spiny thorax x=6..9, head x=11..15
  '.kUvvuuUUvuUvvuk..'  // 8  matte mahogany centerline
]);
const leafLegsE = {
  back: {
    fwd: [[6,7,'u'], [5,4,'k'], [4,3,'k'], [3,2,'k'], [2,1,'k']],
    mid: [[6,7,'u'], [5,4,'k'], [3,3,'k'], [2,2,'k'], [1,1,'k']],
    bck: [[6,7,'u'], [4,4,'k'], [3,3,'k'], [1,2,'k'], [0,1,'k']]
  },
  middle: {
    fwd: [[8,7,'u'], [9,4,'k'], [10,3,'k'], [10,2,'k'], [11,0,'k']],
    mid: [[8,7,'u'], [8,4,'k'], [8,3,'k'], [9,1,'k'], [9,0,'k']],
    bck: [[8,7,'u'], [7,4,'k'], [7,3,'k'], [6,1,'k'], [6,0,'k']]
  },
  front: {
    fwd: [[10,7,'u'], [11,5,'k'], [13,3,'k'], [14,1,'k'], [15,0,'k']],
    mid: [[10,7,'u'], [11,5,'k'], [12,3,'k'], [13,1,'k'], [14,0,'k']],
    bck: [[10,7,'u'], [10,5,'k'], [11,3,'k'], [12,2,'k'], [13,1,'k']]
  }
};
const leafAntE = {
  a: [[15,6,'u'], [16,5,'k'], [16,4,'k'], [17,5,'k']],
  b: [[15,6,'u'], [16,5,'k'], [17,4,'k'], [17,5,'k']]
};

const leafBodySE = buildDiagBody(18, [
  { name: 'gaster', u0: -5.4, ru: 3.1, rv: 3.0 },
  { name: 'link1', u0: -2.0, ru: 0.9, rv: 0.9 },
  { name: 'thorax', u0: 0.6, ru: 2.3, rv: 2.0 },
  { name: 'link2', u0: 3.2, ru: 0.9, rv: 0.9 },
  { name: 'head', u0: 5.8, ru: 2.5, rv: 3.3 }
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'u';
  if (it.part === 'gaster') return av < 1.1 ? 'v' : av < 2.0 ? 'U' : 'u';
  if (it.part === 'thorax') return av < 0.9 ? 'v' : 'U';
  return av < 1.1 ? 'v' : av < 2.1 ? 'U' : 'u';
});
// Add two pairs of crisp visible THORAX SPINES ('v') projecting symmetrically from leafcutter thorax!
plot(leafBodySE, 9, 5, 'v'); plot(leafBodySE, 5, 9, 'v');
plot(leafBodySE, 11, 7, 'v'); plot(leafBodySE, 7, 11, 'v');
plot(leafBodySE, 15, 15, 'k');

const leafLegsSE = {
  back: {
    fwd: [[8,6,'u'], [7,4,'k'], [7,2,'k'], [6,1,'k'], [5,0,'k']],
    mid: [[8,6,'u'], [7,4,'k'], [6,2,'k'], [5,1,'k'], [4,0,'k']],
    bck: [[8,6,'u'], [6,4,'k'], [5,2,'k'], [4,1,'k'], [3,0,'k']]
  },
  middle: {
    fwd: [[10,7,'u'], [11,5,'k'], [13,4,'k'], [14,3,'k'], [15,2,'k']],
    mid: [[10,7,'u'], [11,5,'k'], [12,4,'k'], [13,3,'k'], [14,2,'k']],
    bck: [[10,7,'u'], [10,5,'k'], [11,3,'k'], [12,2,'k'], [13,1,'k']]
  },
  front: {
    fwd: [[11,8,'u'], [13,8,'k'], [15,8,'k'], [16,8,'k'], [17,9,'k']],
    mid: [[11,8,'u'], [13,7,'k'], [14,7,'k'], [16,7,'k'], [17,8,'k']],
    bck: [[11,8,'u'], [12,7,'k'], [14,6,'k'], [15,6,'k'], [16,7,'k']]
  }
};
const leafAntSE = {
  a: [[15,11,'u'], [16,11,'k'], [17,12,'k'], [17,14,'k']],
  b: [[15,11,'u'], [16,10,'k'], [17,11,'k'], [17,13,'k']]
};

const leafcutterSprite = {
  w: 18, h: 18,
  e: buildTripodE(18, 18, leafBodyE, leafLegsE, leafAntE, 'k', 'k'),
  se: buildTripodSE(18, leafBodySE, leafLegsSE, leafAntSE, 'k', 'k'),
  idle: buildIdleE(18, 18, leafBodyE, leafLegsE, leafAntE, 'k', 'k'),
  idle_se: buildIdleSE(18, leafBodySE, leafLegsSE, leafAntSE, 'k', 'k')
};

// ============================================================================
// 4. FIRE WORKER (18x18) — Copper-red head & thorax, 2-node waist, DARK soot gaster
// ============================================================================
const fireBodyE = bodyFromTopHalf(18, 18, [
  '..................', // 0
  '..................', // 1
  '..................', // 2
  '..................', // 3
  '..................', // 4
  '..................', // 5
  '.kkkk........kk...', // 6  dark gaster x=1..4; copper head x=13..14
  'kKKKKk..kkk.krfk..', // 7  DARK soot gaster (K), 2-px waist x=6..7, copper thorax x=8..10, head x=12..15
  'kKdbdKfrfFfrfFfrk.'  // 8  DARK gaster with subtle d/b sheen + vivid copper-red head & thorax!
]);
const fireLegsE = {
  back: {
    fwd: [[8,6,'r'], [7,5,'k'], [6,4,'k'], [5,3,'k'], [4,2,'k']],
    mid: [[8,6,'r'], [6,5,'k'], [5,4,'k'], [4,3,'k'], [3,2,'k']],
    bck: [[8,6,'r'], [6,5,'k'], [4,4,'k'], [3,3,'k'], [2,2,'k']]
  },
  middle: {
    fwd: [[9,6,'r'], [10,5,'k'], [10,4,'k'], [11,3,'k'], [11,1,'k']],
    mid: [[9,6,'r'], [9,5,'k'], [9,4,'k'], [9,3,'k'], [10,1,'k']],
    bck: [[9,6,'r'], [8,5,'k'], [8,4,'k'], [8,3,'k'], [7,1,'k']]
  },
  front: {
    fwd: [[10,6,'r'], [11,5,'k'], [12,4,'k'], [14,3,'k'], [15,2,'k']],
    mid: [[10,6,'r'], [11,5,'k'], [12,4,'k'], [13,3,'k'], [14,2,'k']],
    bck: [[10,6,'r'], [10,5,'k'], [11,4,'k'], [12,3,'k'], [13,2,'k']]
  }
};
const fireAntE = {
  a: [[15,6,'r'], [16,5,'k'], [16,4,'k'], [17,5,'k']],
  b: [[15,6,'r'], [16,5,'k'], [17,4,'k'], [17,5,'k']]
};

const fireBodySE = buildDiagBody(18, [
  { name: 'gaster', u0: -5.4, ru: 3.7, rv: 3.4 },
  { name: 'link1', u0: -1.6, ru: 1.2, rv: 0.9 },
  { name: 'thorax', u0: 1.1, ru: 2.5, rv: 2.4 },
  { name: 'link2', u0: 3.6, ru: 0.9, rv: 0.9 },
  { name: 'head', u0: 6.0, ru: 2.7, rv: 2.9 }
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part === 'gaster') return av < 0.7 && Math.abs(it.u + 5.5) < 1.2 ? 'b' : av < 1.3 ? 'd' : 'K';
  if (it.part.startsWith('link')) return 'r';
  if (it.part === 'thorax') return av < 0.95 ? 'F' : 'f';
  return av < 1.0 ? 'F' : av < 1.9 ? 'f' : 'r';
});
plot(fireBodySE, 15, 15, 'k');

const fireLegsSE = {
  back: {
    fwd: [[10,7,'r'], [8,4,'k'], [7,3,'k'], [6,2,'k'], [5,1,'k']],
    mid: [[10,7,'r'], [8,4,'k'], [7,2,'k'], [6,1,'k'], [4,1,'k']],
    bck: [[10,7,'r'], [7,4,'k'], [6,2,'k'], [5,1,'k'], [3,0,'k']]
  },
  middle: {
    fwd: [[10,7,'r'], [11,5,'k'], [12,4,'k'], [13,4,'k'], [14,3,'k']],
    mid: [[10,7,'r'], [11,5,'k'], [12,4,'k'], [13,3,'k'], [14,2,'k']],
    bck: [[10,7,'r'], [10,5,'k'], [11,4,'k'], [12,3,'k'], [13,1,'k']]
  },
  front: {
    fwd: [[11,8,'r'], [13,8,'k'], [14,8,'k'], [15,8,'k'], [16,9,'k']],
    mid: [[11,8,'r'], [13,7,'k'], [14,7,'k'], [15,7,'k'], [16,8,'k']],
    bck: [[11,8,'r'], [13,7,'k'], [14,6,'k'], [15,6,'k'], [16,7,'k']]
  }
};
const fireAntSE = {
  a: [[15,12,'r'], [16,12,'k'], [17,13,'k'], [17,14,'k']],
  b: [[15,12,'r'], [16,11,'k'], [17,12,'k'], [17,13,'k']]
};

const fireSprite = {
  w: 18, h: 18,
  e: buildTripodE(18, 18, fireBodyE, fireLegsE, fireAntE, 'k', 'k'),
  se: buildTripodSE(18, fireBodySE, fireLegsSE, fireAntSE, 'k', 'k'),
  idle: buildIdleE(18, 18, fireBodyE, fireLegsE, fireAntE, 'k', 'k'),
  idle_se: buildIdleSE(18, fireBodySE, fireLegsSE, fireAntSE, 'k', 'k')
};

// ============================================================================
// 5. RIVAL WORKER (18x18) — Cool blue-black/steel-indigo, ANGULAR squared-front head, tapered gaster
// ============================================================================
const rivalWorkerBodyE = bodyFromTopHalf(18, 18, [
  '..................', // 0
  '..................', // 1
  '..................', // 2
  '..................', // 3
  '..................', // 4
  '..................', // 5
  '..NNN........NNN..', // 6  tapered gaster + ANGULAR squared-front head
  '.NniiN.NNNN.NniIN.', // 7
  'NniIjNniIinNiIjN..'  // 8  pointed rear gaster at x=0, cool steel-indigo center sheen
]);
plot(rivalWorkerBodyE, 16, 7, 'N');
plot(rivalWorkerBodyE, 16, 10, 'N');

const rivalWorkerLegsE = JSON.parse(JSON.stringify(workerLegsE));
remapPts(rivalWorkerLegsE, { k: 'N', d: 'n' });
const rivalWorkerAntE = {
  a: [[15,5,'n'], [16,4,'N'], [17,4,'N'], [17,5,'N']],
  b: [[15,5,'n'], [16,4,'N'], [17,3,'N'], [17,4,'N']]
};

const rivalWorkerBodySE = buildDiagBody(18, [
  { name: 'gaster', u0: -5.4, ru: 3.5, rv: 2.8 },
  { name: 'link1', u0: -1.7, ru: 1.0, rv: 0.9 },
  { name: 'thorax', u0: 0.8, ru: 2.3, rv: 2.1 },
  { name: 'link2', u0: 3.3, ru: 0.9, rv: 0.9 },
  { name: 'head', u0: 5.8, ru: 2.2, rv: 2.7, box: true } // DISTINCT squared angular head!
], 'N', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'n';
  if (it.part === 'gaster') return av < 0.75 && Math.abs(it.u + 5.2) < 1.2 ? 'j' : av < 1.1 ? 'I' : av < 1.9 ? 'i' : 'n';
  if (it.part === 'thorax') return av < 0.9 ? 'I' : 'i';
  return av < 0.75 && it.u > 5.4 ? 'j' : av < 1.2 ? 'I' : 'i';
});
// Pointed rear tip + tiny open pincers at front corners
plot(rivalWorkerBodySE, 1, 1, 'N');
plot(rivalWorkerBodySE, 15, 13, 'N'); plot(rivalWorkerBodySE, 13, 15, 'N');

const rivalWorkerLegsSE = JSON.parse(JSON.stringify(workerLegsSE));
remapPts(rivalWorkerLegsSE, { k: 'N', d: 'n' });
const rivalWorkerAntSE = {
  a: [[14,10,'n'], [16,10,'N'], [17,11,'N'], [16,13,'N']],
  b: [[14,10,'n'], [15,9,'N'], [17,10,'N'], [17,12,'N']]
};

const rivalWorkerSprite = {
  w: 18, h: 18,
  e: buildTripodE(18, 18, rivalWorkerBodyE, rivalWorkerLegsE, rivalWorkerAntE, 'N', 'N'),
  se: buildTripodSE(18, rivalWorkerBodySE, rivalWorkerLegsSE, rivalWorkerAntSE, 'N', 'N'),
  idle: buildIdleE(18, 18, rivalWorkerBodyE, rivalWorkerLegsE, rivalWorkerAntE, 'N', 'N'),
  idle_se: buildIdleSE(18, rivalWorkerBodySE, rivalWorkerLegsSE, rivalWorkerAntSE, 'N', 'N')
};

// ============================================================================
// 6. SOLDIER (22x22) — Reddish-brown major: HUGE heart head, protruding curved mandibles, SOLID thorax
// ============================================================================
const soldierBodyE = bodyFromTopHalf(22, 22, [
  '......................', // 0
  '......................', // 1
  '......................', // 2
  '......................', // 3
  '......................', // 4
  '......................', // 5
  '.............kkkk.....', // 6  HUGE major head top lobe (10px wide!)
  '............krrRRkk...', // 7
  '..kkkk..kkkkkrRRmRkk..', // 8  gaster x=2..5, SOLID thorax x=8..11, head x=12..18, mandible root x=19
  '.krRRrkkrRRrkrRmMRrRMk', // 9  solid thorax (ZERO holes!), curved mandible x=19..21
  'krRmmRrRrRmRRrRmMMRr..'  // 10 open gap between protruding curved mandibles at x=20..21!
]);
plot(soldierBodyE, 20, 8, 'k'); plot(soldierBodyE, 20, 13, 'k');
plot(soldierBodyE, 21, 9, 'k'); plot(soldierBodyE, 21, 12, 'k');

const soldierLegsE = {
  back: {
    fwd: [[8,7,'r'], [7,6,'k'], [6,5,'k'], [5,4,'k'], [4,3,'k'], [3,2,'k']],
    mid: [[8,7,'r'], [7,6,'k'], [5,5,'k'], [4,4,'k'], [3,3,'k'], [2,2,'k']],
    bck: [[8,7,'r'], [6,6,'k'], [5,5,'k'], [3,4,'k'], [2,3,'k'], [1,2,'k']]
  },
  middle: {
    fwd: [[10,7,'r'], [10,5,'k'], [11,4,'k'], [11,3,'k'], [12,1,'k']],
    mid: [[9,7,'r'], [9,5,'k'], [9,4,'k'], [10,3,'k'], [10,1,'k']],
    bck: [[9,7,'r'], [9,5,'k'], [8,4,'k'], [8,3,'k'], [7,1,'k']]
  },
  front: {
    fwd: [[11,7,'r'], [12,5,'k'], [13,4,'k'], [15,3,'k'], [16,2,'k']],
    mid: [[11,7,'r'], [12,5,'k'], [13,4,'k'], [14,3,'k'], [15,2,'k']],
    bck: [[11,7,'r'], [11,5,'k'], [12,4,'k'], [13,3,'k'], [14,2,'k']]
  }
};
const soldierAntE = {
  a: [[18,7,'r'], [19,6,'k'], [20,5,'k'], [21,6,'k']],
  b: [[18,7,'r'], [19,6,'k'], [20,4,'k'], [21,5,'k']]
};

// Soldier SE (22x22): Matched exact mass & proportions to E, with crisp open curved mandibles!
const soldierBodySE = buildDiagBody(22, [
  { name: 'gaster', u0: -6.7, ru: 3.6, rv: 3.4 },
  { name: 'link1', u0: -3.0, ru: 1.1, rv: 1.3 },
  { name: 'thorax', u0: -0.5, ru: 2.8, rv: 3.2 },
  { name: 'link2', u0: 2.3, ru: 1.1, rv: 1.6 },
  { name: 'head', u0: 5.5, ru: 3.8, rv: 5.2 } // HUGE wide heart-shaped major head!
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'r';
  if (it.part === 'gaster') return av < 1.0 ? 'm' : av < 2.2 ? 'R' : 'r';
  if (it.part === 'thorax') return av < 1.05 ? 'm' : av < 2.2 ? 'R' : 'r';
  return av < 1.05 && Math.abs(it.u - 5.5) < 2.0 ? 'M' : av < 2.1 ? 'm' : av < 3.8 ? 'R' : 'r';
});
// Carve crisp open curved protruding mandibles at bottom-right tip!
plot(soldierBodySE, 18, 18, '.'); plot(soldierBodySE, 19, 19, '.');
for (const [x, y, ch] of [
  [18, 16, 'R'], [19, 16, 'M'], [20, 16, 'k'],
  [19, 17, 'M'], [20, 17, 'k'], [20, 18, 'k']
]) {
  plot(soldierBodySE, x, y, ch);
  plot(soldierBodySE, y, x, ch);
}

const soldierLegsSE = {
  back: {
    fwd: [[10,7,'r'], [9,4,'k'], [8,3,'k'], [7,2,'k'], [6,1,'k']],
    mid: [[10,7,'r'], [9,4,'k'], [8,2,'k'], [6,1,'k'], [5,1,'k']],
    bck: [[10,7,'r'], [8,4,'k'], [7,2,'k'], [5,1,'k'], [4,0,'k']]
  },
  middle: {
    fwd: [[11,7,'r'], [12,5,'k'], [14,4,'k'], [15,4,'k'], [16,3,'k']],
    mid: [[11,7,'r'], [12,5,'k'], [13,4,'k'], [15,3,'k'], [16,2,'k']],
    bck: [[11,7,'r'], [12,5,'k'], [13,4,'k'], [14,3,'k'], [15,2,'k']]
  },
  front: {
    fwd: [[12,8,'r'], [14,8,'k'], [16,8,'k'], [18,8,'k'], [19,9,'k']],
    mid: [[12,8,'r'], [14,7,'k'], [16,7,'k'], [17,7,'k'], [19,8,'k']],
    bck: [[12,8,'r'], [14,7,'k'], [15,6,'k'], [17,6,'k'], [18,7,'k']]
  }
};
const soldierAntSE = {
  a: [[18,12,'r'], [19,11,'k'], [20,12,'k'], [21,13,'k'], [21,14,'k']],
  b: [[18,12,'r'], [19,11,'k'], [20,11,'k'], [21,12,'k'], [21,13,'k']]
};

const soldierSprite = {
  w: 22, h: 22,
  e: buildTripodE(22, 22, soldierBodyE, soldierLegsE, soldierAntE, 'k', 'k'),
  se: buildTripodSE(22, soldierBodySE, soldierLegsSE, soldierAntSE, 'k', 'k'),
  idle: buildIdleE(22, 22, soldierBodyE, soldierLegsE, soldierAntE, 'k', 'k'),
  idle_se: buildIdleSE(22, soldierBodySE, soldierLegsSE, soldierAntSE, 'k', 'k')
};

// ============================================================================
// 7. RIVAL SOLDIER (22x22) — Cool blue-black/steel-indigo, RECTANGULAR SHIELD HEAD & straight jagged pincers
// ============================================================================
const rivalSoldierBodyE = bodyFromTopHalf(22, 22, [
  '......................', // 0
  '......................', // 1
  '......................', // 2
  '......................', // 3
  '......................', // 4
  '......................', // 5
  '............NNNNNNN...', // 6  elongated rectangular armored shield head
  '............NniIIiN...', // 7
  '..NNNN..NNNNNniIjINNNN', // 8  tapered gaster + solid thorax + straight steel pincer
  '.NniIinNniInNniIIjIiIN', // 9
  'NniIIinNniIinNniIjIin.'  // 10 pointed rear gaster at x=0
]);
plot(rivalSoldierBodyE, 20, 8, 'I'); plot(rivalSoldierBodyE, 20, 13, 'I');
plot(rivalSoldierBodyE, 21, 8, 'N'); plot(rivalSoldierBodyE, 21, 13, 'N');
plot(rivalSoldierBodyE, 20, 9, 'j'); plot(rivalSoldierBodyE, 20, 12, 'j');
plot(rivalSoldierBodyE, 21, 9, 'N'); plot(rivalSoldierBodyE, 21, 12, 'N');

const rivalSoldierLegsE = JSON.parse(JSON.stringify(soldierLegsE));
remapPts(rivalSoldierLegsE, { k: 'N', r: 'n' });
const rivalSoldierAntE = {
  a: [[18,6,'n'], [19,5,'N'], [20,4,'N'], [21,5,'N']],
  b: [[18,6,'n'], [19,5,'N'], [20,3,'N'], [21,4,'N']]
};

const rivalSoldierBodySE = buildDiagBody(22, [
  { name: 'gaster', u0: -6.7, ru: 3.7, rv: 3.2 },
  { name: 'link1', u0: -3.0, ru: 1.1, rv: 1.2 },
  { name: 'thorax', u0: -0.5, ru: 2.8, rv: 3.1 },
  { name: 'link2', u0: 2.3, ru: 1.1, rv: 1.5 },
  { name: 'head', u0: 5.5, ru: 3.7, rv: 4.8, box: true } // DISTINCT rectangular armored shield head!
], 'N', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'n';
  if (it.part === 'gaster') return av < 1.0 ? 'I' : av < 2.2 ? 'i' : 'n';
  if (it.part === 'thorax') return av < 1.05 ? 'I' : av < 2.2 ? 'i' : 'n';
  return av < 1.05 && Math.abs(it.u - 5.5) < 2.2 ? 'j' : av < 2.1 ? 'I' : av < 3.6 ? 'i' : 'n';
});
// Pointed rear gaster tip + crisp straight steel pincers!
plot(rivalSoldierBodySE, 3, 3, 'N');
plot(rivalSoldierBodySE, 18, 18, '.'); plot(rivalSoldierBodySE, 19, 19, '.');
for (const [x, y, ch] of [
  [18, 15, 'N'], [19, 15, 'I'], [20, 15, 'N'],
  [19, 16, 'j'], [20, 16, 'N'], [20, 17, 'N']
]) {
  plot(rivalSoldierBodySE, x, y, ch);
  plot(rivalSoldierBodySE, y, x, ch);
}

const rivalSoldierLegsSE = JSON.parse(JSON.stringify(soldierLegsSE));
remapPts(rivalSoldierLegsSE, { k: 'N', r: 'n' });
const rivalSoldierAntSE = {
  a: [[18,11,'n'], [19,10,'N'], [20,11,'N'], [21,12,'N']],
  b: [[18,11,'n'], [19,10,'N'], [20,10,'N'], [21,11,'N']]
};

const rivalSoldierSprite = {
  w: 22, h: 22,
  e: buildTripodE(22, 22, rivalSoldierBodyE, rivalSoldierLegsE, rivalSoldierAntE, 'N', 'N'),
  se: buildTripodSE(22, rivalSoldierBodySE, rivalSoldierLegsSE, rivalSoldierAntSE, 'N', 'N'),
  idle: buildIdleE(22, 22, rivalSoldierBodyE, rivalSoldierLegsE, rivalSoldierAntE, 'N', 'N'),
  idle_se: buildIdleSE(22, rivalSoldierBodySE, rivalSoldierLegsSE, rivalSoldierAntSE, 'N', 'N')
};

// ============================================================================
// 8. QUEEN (30x30) — Huge banded gaster, broad bulky thorax WITH WING SCARS, small royal head
// ============================================================================
const queenBodyE = bodyFromTopHalf(30, 30, [
  '..............................', // 0
  '..............................', // 1
  '..............................', // 2
  '..............................', // 3
  '..............................', // 4
  '..............................', // 5
  '..............................', // 6
  '..............................', // 7
  '..............................', // 8
  '....kkkkkkkk..................', // 9  HUGE gaster x=1..14 (12px wide!)
  '..kkqqbqqbqqkk...kkkkkk.......', // 10 BROAD BULKY THORAX x=16..23 (10px wide!)
  '.kqqbbqbbqbbqqk.kddbbddk......', // 11
  '.kqbbqbbqbbqbbk.kdkhpbdk.kkk..', // 12 WING SCAR (khp) in dark socket on thorax shoulder! Small head x=25..28
  'kqbbqbaabqbaabqkkdbaabddkdbk..', // 13
  'kqbbaahhaaahhaqddkbaahabddbahk'  // 14 glossy royal center sheen; mandible at x=29
]);
plot(queenBodyE, 15, 13, 'k'); plot(queenBodyE, 15, 16, 'k');
plot(queenBodyE, 15, 14, 'd'); plot(queenBodyE, 15, 15, 'd');
plot(queenBodyE, 24, 13, 'k'); plot(queenBodyE, 24, 16, 'k');
plot(queenBodyE, 24, 14, 'd'); plot(queenBodyE, 24, 15, 'd');
plot(queenBodyE, 28, 13, 'k'); plot(queenBodyE, 28, 16, 'k');
plot(queenBodyE, 29, 14, 'k'); plot(queenBodyE, 29, 15, 'k');

const queenLegsE = {
  back: {
    fwd: [[17,9,'d'], [16,8,'d'], [15,7,'k'], [14,6,'k'], [13,5,'k'], [11,4,'k'], [10,3,'k']],
    mid: [[17,9,'d'], [16,8,'d'], [15,7,'k'], [13,6,'k'], [12,5,'k'], [10,4,'k'], [9,3,'k']],
    bck: [[17,9,'d'], [16,8,'d'], [14,7,'k'], [13,6,'k'], [11,5,'k'], [9,4,'k'], [8,3,'k']]
  },
  middle: {
    fwd: [[19,9,'d'], [19,7,'d'], [20,6,'k'], [20,5,'k'], [21,4,'k'], [21,2,'k']],
    mid: [[19,9,'d'], [19,7,'d'], [19,6,'k'], [19,5,'k'], [20,4,'k'], [20,2,'k']],
    bck: [[19,9,'d'], [18,7,'d'], [18,6,'k'], [18,5,'k'], [17,4,'k'], [17,2,'k']]
  },
  front: {
    fwd: [[21,9,'d'], [22,8,'d'], [23,7,'k'], [24,6,'k'], [25,5,'k'], [26,4,'k'], [27,3,'k']],
    mid: [[21,9,'d'], [22,8,'d'], [23,7,'k'], [24,6,'k'], [24,5,'k'], [25,4,'k'], [26,3,'k']],
    bck: [[21,9,'d'], [21,8,'d'], [22,7,'k'], [23,6,'k'], [23,5,'k'], [24,4,'k'], [25,3,'k']]
  }
};
const queenAntE = {
  a: [[27,11,'d'], [28,10,'k'], [28,9,'k'], [29,8,'k'], [29,10,'k']],
  b: [[27,11,'d'], [28,10,'k'], [29,9,'k'], [29,10,'k'], [29,11,'k']]
};

// Queen SE (30x30): Full matched royal size (~100% of E!) with huge banded gaster, broad thorax + wing scars, small head
const queenBodySE = buildDiagBody(30, [
  { name: 'gaster', u0: -7.4, ru: 7.4, rv: 6.5 },
  { name: 'link1', u0: 0.4, ru: 1.5, rv: 1.6 },
  { name: 'thorax', u0: 5.0, ru: 4.5, rv: 5.6 },
  { name: 'link2', u0: 9.8, ru: 1.3, rv: 1.6 },
  { name: 'head', u0: 12.2, ru: 2.7, rv: 3.3 }
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'd';
  if (it.part === 'gaster') {
    const band = (Math.floor(it.u + 20) % 3) === 0;
    if (av < 0.85) return band ? 'a' : 'h';
    if (av < 2.1) return band ? 'b' : 'a';
    if (av < 4.2) return band ? 'q' : 'b';
    return 'q';
  }
  if (it.part === 'thorax') {
    if (av < 0.9) return 'h';
    if (av < 2.1) return 'a';
    if (av < 3.9) return 'b';
    return 'd';
  }
  // Head
  return av < 0.9 ? 'h' : av < 1.7 ? 'a' : 'b';
});
// Symmetrical pale WING-SCAR marks inside dark sockets on queen's broad thorax shoulders!
// Thorax center along diag is (14.5 + 5*0.707) ≈ (18.0, 18.0); shoulders at (+2.5,-2.5) -> (20..21, 15..16)
for (const [x, y, ch] of [
  [20, 15, 'k'], [21, 16, 'k'], [20, 16, 'h'], [19, 15, 'p']
]) {
  plot(queenBodySE, x, y, ch);
  plot(queenBodySE, y, x, ch);
}
plot(queenBodySE, 25, 25, 'k'); plot(queenBodySE, 26, 25, 'k'); plot(queenBodySE, 25, 26, 'k');

const queenLegsSE = {
  back: {
    fwd: [[18,12,'d'], [18,10,'d'], [17,8,'k'], [16,6,'k'], [14,4,'k'], [13,3,'k']],
    mid: [[18,12,'d'], [17,10,'d'], [16,8,'k'], [15,6,'k'], [13,4,'k'], [12,3,'k']],
    bck: [[18,12,'d'], [17,10,'d'], [15,8,'k'], [14,6,'k'], [12,5,'k'], [11,4,'k']]
  },
  middle: {
    fwd: [[20,14,'d'], [22,13,'d'], [23,11,'k'], [25,10,'k'], [26,9,'k'], [27,8,'k']],
    mid: [[20,14,'d'], [22,12,'d'], [23,11,'k'], [24,9,'k'], [26,8,'k'], [27,7,'k']],
    bck: [[20,14,'d'], [21,12,'d'], [22,10,'k'], [23,8,'k'], [25,7,'k'], [26,6,'k']]
  },
  front: {
    fwd: [[22,16,'d'], [24,16,'d'], [26,15,'k'], [27,15,'k'], [28,16,'k'], [29,17,'k']],
    mid: [[22,16,'d'], [24,15,'d'], [25,15,'k'], [27,14,'k'], [28,15,'k'], [29,16,'k']],
    bck: [[22,16,'d'], [23,15,'d'], [25,14,'k'], [26,14,'k'], [27,14,'k'], [28,15,'k']]
  }
};
const queenAntSE = {
  a: [[25,21,'d'], [26,20,'k'], [27,20,'k'], [28,21,'k'], [28,22,'k']],
  b: [[25,21,'d'], [26,20,'k'], [27,19,'k'], [28,20,'k'], [29,21,'k']]
};

const queenSprite = {
  w: 30, h: 30,
  e: buildTripodE(30, 30, queenBodyE, queenLegsE, queenAntE, 'k', 'k'),
  se: buildTripodSE(30, queenBodySE, queenLegsSE, queenAntSE, 'k', 'k'),
  idle: buildIdleE(30, 30, queenBodyE, queenLegsE, queenAntE, 'k', 'k'),
  idle_se: buildIdleSE(30, queenBodySE, queenLegsSE, queenAntSE, 'k', 'k')
};

// ============================================================================
// 9. ALATE (26x26) — Winged reproductive: two pairs of translucent veined wings folded back over gaster
// ============================================================================
const alateBodyE = bodyFromTopHalf(26, 26, [
  '..........................', // 0
  '..........................', // 1
  '..........................', // 2
  '..........................', // 3
  '..........................', // 4
  '..........................', // 5
  '..........................', // 6
  '..........................', // 7
  '..........................', // 8
  '......kkkkkk...kkkkk......', // 9  gaster x=6..11, bulky flight thorax x=15..19
  '.....kqbbbqqk.kdbbbdk.kkk.', // 10 head x=21..24
  '....kqbaaaabqkdbbaabdkdbk.', // 11
  '....kqbahhaaqddbahhabdbahk'  // 12 glossy royal center line
]);
plot(alateBodyE, 14, 11, 'k'); plot(alateBodyE, 14, 14, 'k');
plot(alateBodyE, 25, 12, 'k'); plot(alateBodyE, 25, 13, 'k');

function alateWingsE(g, frameIdx) {
  const shift = (frameIdx === 1 || frameIdx === 3) ? 1 : 0;
  const wingTop = [
    '..........................', // 0
    '..........................', // 1
    '..........................', // 2
    '..........................', // 3
    '..........................', // 4
    '....wwwwwwwwww............', // 5
    '..wwWWWWVWWWWVww..........', // 6
    '.wWWWVWWWWVWWWWWww........', // 7
    '.wWWVWWWWVWWWWWVWWw.......', // 8
    '..wWWWWVWWWWVWWWWWW.......', // 9
    '...wVVWWWWVWWWWWWW........', // 10
    '.....wwwwwwwwVWW..........'  // 11
  ];
  for (let y = 5; y <= 11; y++) {
    for (let x = 1; x <= 18; x++) {
      const ch = wingTop[y][x];
      if (ch === '.') continue;
      const sx = x - (y <= 7 ? shift : 0);
      if (sx >= 1 && sx < 26) {
        plot(g, sx, y, ch);
        plot(g, sx, 25 - y, ch);
      }
    }
  }
}

const alateLegsE = {
  back: {
    fwd: [[15,8,'d'], [14,6,'k'], [13,4,'k'], [12,3,'k'], [11,2,'k']],
    mid: [[15,8,'d'], [14,6,'k'], [12,4,'k'], [11,3,'k'], [10,2,'k']],
    bck: [[15,8,'d'], [13,6,'k'], [12,4,'k'], [10,3,'k'], [9,2,'k']]
  },
  middle: {
    fwd: [[17,8,'d'], [17,6,'k'], [18,4,'k'], [18,3,'k'], [19,1,'k']],
    mid: [[17,8,'d'], [17,6,'k'], [17,4,'k'], [18,3,'k'], [18,1,'k']],
    bck: [[17,8,'d'], [16,6,'k'], [16,4,'k'], [16,3,'k'], [15,1,'k']]
  },
  front: {
    fwd: [[19,8,'d'], [20,7,'k'], [21,5,'k'], [22,4,'k'], [23,3,'k']],
    mid: [[19,8,'d'], [20,7,'k'], [21,5,'k'], [21,4,'k'], [22,3,'k']],
    bck: [[19,8,'d'], [19,7,'k'], [20,5,'k'], [21,4,'k'], [21,3,'k']]
  }
};
const alateAntE = {
  a: [[23,9,'d'], [24,8,'k'], [25,7,'k'], [25,8,'k']],
  b: [[23,9,'d'], [24,8,'k'], [24,7,'k'], [25,7,'k']]
};

const alateBodySE = buildDiagBody(26, [
  { name: 'gaster', u0: -4.2, ru: 4.8, rv: 3.9 },
  { name: 'link1', u0: 0.9, ru: 1.3, rv: 1.3 },
  { name: 'thorax', u0: 4.5, ru: 3.4, rv: 3.9 },
  { name: 'link2', u0: 8.1, ru: 1.1, rv: 1.3 },
  { name: 'head', u0: 10.6, ru: 2.4, rv: 2.8 }
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'd';
  if (it.part === 'gaster' || it.part === 'thorax') return av < 0.85 ? 'h' : av < 1.8 ? 'a' : av < 2.9 ? 'b' : 'q';
  return av < 0.85 ? 'h' : av < 1.7 ? 'a' : 'b';
});
plot(alateBodySE, 22, 22, 'k');

// Full-mass translucent veined wings matching E's exact wing area & sweep!
function alateWingsSE(g, frameIdx) {
  const cx = 12.5, cy = 12.5, invS = Math.SQRT1_2;
  const shift = (frameIdx === 1 || frameIdx === 3) ? 0.5 : 0;
  for (let y = 0; y < 26; y++) {
    for (let x = 0; x < 26; x++) {
      const dx = x - cx, dy = y - cy;
      const u = (dx + dy) * invS;
      const v = (dx - dy) * invS;
      const av = Math.abs(v);
      const du = (u - (-3.5 - shift)) / 9.2;
      const dv = (av - 4.4) / 3.6;
      const d = du * du + dv * dv;
      if (d <= 1.0 && av >= 1.1 && u <= 5.6) {
        if (d > 0.74 && av > 4.4) g[y][x] = 'w';
        else if (d > 0.82) g[y][x] = 'w';
        else if (Math.abs((u - av * 0.65) % 3.5) < 0.55 || Math.abs(av - 4.3) < 0.35) g[y][x] = 'V';
        else g[y][x] = 'W';
      }
    }
  }
}

const alateLegsSE = {
  back: {
    fwd: [[16,11,'d'], [16,9,'k'], [15,7,'k'], [14,5,'k'], [13,4,'k']],
    mid: [[16,11,'d'], [15,9,'k'], [14,7,'k'], [13,5,'k'], [12,4,'k']],
    bck: [[16,11,'d'], [15,9,'k'], [13,7,'k'], [12,6,'k'], [11,5,'k']]
  },
  middle: {
    fwd: [[17,13,'d'], [19,12,'k'], [20,10,'k'], [22,9,'k'], [23,8,'k']],
    mid: [[17,13,'d'], [18,11,'k'], [20,10,'k'], [21,8,'k'], [22,7,'k']],
    bck: [[17,13,'d'], [18,11,'k'], [19,9,'k'], [20,8,'k'], [21,7,'k']]
  },
  front: {
    fwd: [[18,15,'d'], [20,15,'k'], [22,14,'k'], [23,14,'k'], [24,15,'k']],
    mid: [[18,15,'d'], [20,14,'k'], [21,14,'k'], [23,13,'k'], [24,14,'k']],
    bck: [[18,15,'d'], [19,14,'k'], [21,13,'k'], [22,13,'k'], [23,14,'k']]
  }
};
const alateAntSE = {
  a: [[22,18,'d'], [23,17,'k'], [24,17,'k'], [25,18,'k']],
  b: [[22,18,'d'], [23,17,'k'], [24,16,'k'], [25,17,'k']]
};

const alateSprite = {
  w: 26, h: 26,
  e: buildTripodE(26, 26, alateBodyE, alateLegsE, alateAntE, 'k', 'k', alateWingsE),
  se: buildTripodSE(26, alateBodySE, alateLegsSE, alateAntSE, 'k', 'k', alateWingsSE)
};

// ============================================================================
// 10. BEETLE (22x22) — Tough forest beetle: shiny iridescent elytra with central seam, 6 legs
// ============================================================================
const beetleBodyE = bodyFromTopHalf(22, 22, [
  '......................', // 0
  '......................', // 1
  '......................', // 2
  '......................', // 3
  '......................', // 4
  '....kkkkkkkk..........', // 5  broad oval elytra x=1..13 (12px wide)
  '..kkBBEEEEBBkk.kkk....', // 6  pronotum shield x=14..17
  '.kBBETTTTTTEBBkBBBk...', // 7  glossy curved teal sheen on EACH elytron
  '.kBETTjjTTTEBBkBEEBk..', // 8
  'kBBEEEEEETEEBBkBETBkBk', // 9
  'kBBBBBBBBBBBBBkBEBBkBk'  // 10 crisp central elytra SEAM!
]);
plot(beetleBodyE, 14, 7, 'k'); plot(beetleBodyE, 14, 14, 'k');
plot(beetleBodyE, 14, 8, 'B'); plot(beetleBodyE, 14, 13, 'B');
plot(beetleBodyE, 14, 9, 'B'); plot(beetleBodyE, 14, 12, 'B');
plot(beetleBodyE, 14, 10, 'k'); plot(beetleBodyE, 14, 11, 'k');
plot(beetleBodyE, 18, 8, 'k'); plot(beetleBodyE, 18, 13, 'k');
plot(beetleBodyE, 19, 8, 'k'); plot(beetleBodyE, 19, 13, 'k');
plot(beetleBodyE, 18, 9, 'B'); plot(beetleBodyE, 18, 12, 'B');
plot(beetleBodyE, 19, 9, 'E'); plot(beetleBodyE, 19, 12, 'E');
plot(beetleBodyE, 20, 9, 'k'); plot(beetleBodyE, 20, 12, 'k');
plot(beetleBodyE, 21, 9, 'k'); plot(beetleBodyE, 21, 12, 'k');
plot(beetleBodyE, 20, 10, 'k'); plot(beetleBodyE, 20, 11, 'k');
plot(beetleBodyE, 21, 10, '.'); plot(beetleBodyE, 21, 11, '.');

const beetleLegsE = {
  back: {
    fwd: [[7,4,'B'], [6,3,'k'], [5,2,'k'], [4,2,'k'], [3,1,'k']],
    mid: [[7,4,'B'], [6,3,'k'], [4,2,'k'], [3,2,'k'], [2,1,'k']],
    bck: [[7,4,'B'], [5,3,'k'], [4,2,'k'], [2,2,'k'], [1,1,'k']]
  },
  middle: {
    fwd: [[11,4,'B'], [11,3,'k'], [12,2,'k'], [12,1,'k'], [13,1,'k']],
    mid: [[11,4,'B'], [11,3,'k'], [11,2,'k'], [12,1,'k'], [12,0,'k']],
    bck: [[11,4,'B'], [10,3,'k'], [10,2,'k'], [10,1,'k'], [9,0,'k']]
  },
  front: {
    fwd: [[15,5,'B'], [16,4,'k'], [17,3,'k'], [18,2,'k'], [19,2,'k']],
    mid: [[15,5,'B'], [16,4,'k'], [17,3,'k'], [17,2,'k'], [18,1,'k']],
    bck: [[15,5,'B'], [15,4,'k'], [16,3,'k'], [17,2,'k'], [17,1,'k']]
  }
};
const beetleAntE = {
  a: [[19,7,'k'], [20,6,'k'], [21,5,'k']],
  b: [[19,7,'k'], [20,6,'k'], [21,6,'k']]
};

// Beetle SE (22x22): Full matched broad oval metallic carapace with crisp diagonal seam!
const beetleBodySE = buildDiagBody(22, [
  { name: 'elytra', u0: -3.1, ru: 7.3, rv: 6.5 },
  { name: 'pronotum', u0: 5.0, ru: 3.1, rv: 5.2 },
  { name: 'head', u0: 8.4, ru: 2.1, rv: 2.8 }
], 'k', (it, x, y) => {
  const av = Math.abs(it.v);
  if (it.part === 'elytra') {
    if (x === y) return 'k'; // CRISP CENTRAL SEAM dividing left and right wing cases!
    if (Math.abs(it.u - 2.9) < 0.7) return 'k'; // elytra-pronotum suture
    if (av >= 2.0 && av <= 4.1 && it.u >= -7.8 && it.u <= 1.2) {
      return (av >= 2.5 && av <= 3.4 && it.u >= -5.0 && it.u <= -1.8) ? 'j' : 'T';
    }
    return av <= 5.2 ? 'E' : 'B';
  }
  if (it.part === 'pronotum') return av < 1.3 ? 'T' : av < 3.4 ? 'E' : 'B';
  return av < 1.1 ? 'E' : 'B';
});
plot(beetleBodySE, 19, 17, 'k'); plot(beetleBodySE, 17, 19, 'k');
plot(beetleBodySE, 20, 18, 'k'); plot(beetleBodySE, 18, 20, 'k');

const beetleLegsSE = {
  back: {
    fwd: [[11,4,'B'], [11,3,'k'], [10,1,'k'], [9,1,'k'], [8,0,'k']],
    mid: [[11,4,'B'], [10,2,'k'], [9,1,'k'], [8,1,'k'], [7,0,'k']],
    bck: [[11,4,'B'], [10,2,'k'], [8,1,'k'], [7,1,'k'], [6,0,'k']]
  },
  middle: {
    fwd: [[14,6,'B'], [15,5,'k'], [16,4,'k'], [17,4,'k'], [18,3,'k']],
    mid: [[14,6,'B'], [15,5,'k'], [16,4,'k'], [17,3,'k'], [18,2,'k']],
    bck: [[14,6,'B'], [14,4,'k'], [15,3,'k'], [16,2,'k'], [17,1,'k']]
  },
  front: {
    fwd: [[17,10,'B'], [18,9,'k'], [19,9,'k'], [20,9,'k'], [21,10,'k']],
    mid: [[17,10,'B'], [18,9,'k'], [19,8,'k'], [20,8,'k'], [21,9,'k']],
    bck: [[17,10,'B'], [17,8,'k'], [18,8,'k'], [19,7,'k'], [20,8,'k']]
  }
};
const beetleAntSE = {
  a: [[18,14,'k'], [20,13,'k'], [21,14,'k']],
  b: [[18,14,'k'], [20,13,'k'], [21,13,'k']]
};

const beetleSprite = {
  w: 22, h: 22,
  e: buildTripodE(22, 22, beetleBodyE, beetleLegsE, beetleAntE, 'k', 'k'),
  se: buildTripodSE(22, beetleBodySE, beetleLegsSE, beetleAntSE, 'k', 'k')
};

// ============================================================================
// 11. WORM (18x18) — Pink-brown earthworm with ring segments & pale clitellum saddle (4-frame wriggle)
// ============================================================================
function buildWormE(phase) {
  const g = makeGrid(18, 18);
  const meta = Array.from({ length: 18 }, () => Array(18).fill(null));
  for (let t = 0; t <= 48; t++) {
    const s = t / 48;
    const cx = 1.5 + s * 15.0;
    const cy = 8.5 + Math.sin(s * Math.PI * 2 + phase) * 1.55;
    const isSaddle = s >= 0.56 && s <= 0.72;
    const rad = (s < 0.08 || s > 0.92) ? 1.3 : isSaddle ? 2.25 : 1.95;
    for (let y = Math.floor(cy - rad - 1); y <= Math.ceil(cy + rad + 1); y++) {
      for (let x = Math.floor(cx - rad - 1); x <= Math.ceil(cx + rad + 1); x++) {
        if (x < 0 || x >= 18 || y < 0 || y >= 18) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (d <= rad && (!meta[y][x] || d < meta[y][x].d)) meta[y][x] = { d, s, isSaddle };
      }
    }
  }
  for (let y = 0; y < 18; y++) {
    for (let x = 0; x < 18; x++) {
      const m = meta[y][x];
      if (!m) continue;
      const edge = !meta[y - 1]?.[x] || !meta[y + 1]?.[x] || !meta[y]?.[x - 1] || !meta[y]?.[x + 1];
      if (edge) { g[y][x] = 'k'; continue; }
      if (m.isSaddle) g[y][x] = m.d < 0.9 ? 'e' : '9';
      else {
        const ring = Math.floor(m.s * 11) % 2 === 0;
        g[y][x] = m.d < 0.8 ? (ring ? '9' : '7') : (ring ? '7' : '8');
      }
    }
  }
  return toStrings(g);
}

function buildWormSE(phase) {
  const g = makeGrid(18, 18);
  const meta = Array.from({ length: 18 }, () => Array(18).fill(null));
  const invS = Math.SQRT1_2;
  for (let t = 0; t <= 48; t++) {
    const s = t / 48;
    const u = (s - 0.5) * 15.0;
    const v = Math.sin(s * Math.PI * 2 + phase) * 1.55;
    const cx = 8.5 + (u + v) * invS;
    const cy = 8.5 + (u - v) * invS;
    const isSaddle = s >= 0.56 && s <= 0.72;
    const rad = (s < 0.08 || s > 0.92) ? 1.25 : isSaddle ? 2.15 : 1.85;
    for (let y = Math.floor(cy - rad - 1); y <= Math.ceil(cy + rad + 1); y++) {
      for (let x = Math.floor(cx - rad - 1); x <= Math.ceil(cx + rad + 1); x++) {
        if (x < 0 || x >= 18 || y < 0 || y >= 18) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (d <= rad && (!meta[y][x] || d < meta[y][x].d)) meta[y][x] = { d, s, isSaddle };
      }
    }
  }
  for (let y = 0; y < 18; y++) {
    for (let x = 0; x < 18; x++) {
      const m = meta[y][x];
      if (!m) continue;
      const edge = !meta[y - 1]?.[x] || !meta[y + 1]?.[x] || !meta[y]?.[x - 1] || !meta[y]?.[x + 1];
      if (edge) { g[y][x] = 'k'; continue; }
      if (m.isSaddle) g[y][x] = m.d < 0.85 ? 'e' : '9';
      else {
        const ring = Math.floor(m.s * 11) % 2 === 0;
        g[y][x] = m.d < 0.75 ? (ring ? '9' : '7') : (ring ? '7' : '8');
      }
    }
  }
  return toStrings(g);
}

const wormSprite = {
  w: 18, h: 18,
  e: [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].map(buildWormE),
  se: [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].map(buildWormSE)
};

// ============================================================================
// 12. SPIDER (26x26) — Naturalistic Wolf Spider: 2 body parts, eye cluster, 8 banded legs (4+4 gait)
// ============================================================================
const spiderBodyE = bodyFromTopHalf(26, 26, [
  '..........................', // 0
  '..........................', // 1
  '..........................', // 2
  '..........................', // 3
  '..........................', // 4
  '..........................', // 5
  '..........................', // 6
  '..........................', // 7
  '......kkkkk...............', // 8   plump oval abdomen x=4..12
  '....kkggQggkk....kkkk.....', // 9   broad pear cephalothorax x=14..21 (NO 3-part ant waist!)
  '...kgQJgQgJQgk..kggQgkk...', // 10  naturalistic dorsal chevron fur markings
  '..kgQgJgQgJgQgkkgQggQ00k..', // 11  forward dark wolf-spider eye cluster (0)
  '.kggQJJJJJJJQggkQJJJ0J00k.'  // 12  pale median stripe (J) + glossy dark 4-eye cluster
]);
// Crisp narrow pedicel waist at x=13 and dark fangs/chelicerae at x=22..23
plot(spiderBodyE, 13, 11, 'k'); plot(spiderBodyE, 13, 14, 'k');
plot(spiderBodyE, 13, 12, 'g'); plot(spiderBodyE, 13, 13, 'g');
plot(spiderBodyE, 22, 11, 'k'); plot(spiderBodyE, 22, 14, 'k');
plot(spiderBodyE, 22, 12, '0'); plot(spiderBodyE, 22, 13, '0');
plot(spiderBodyE, 23, 12, 'k'); plot(spiderBodyE, 23, 13, 'k');

// 8-connected continuous jointed wolf-spider legs (4 distinct pairs per side, banded g/Q/J/k)
const spiderLegsE = {
  l4: { // Rear pair (longest, sweeps far backward past the abdomen)
    fwd: [[14,9,'g'], [13,8,'Q'], [12,7,'Q'], [11,6,'J'], [10,5,'g'], [9,4,'k'], [8,4,'g'], [7,3,'k'], [6,3,'k'], [5,2,'k'], [4,2,'k'], [3,1,'k'], [2,1,'k']],
    mid: [[14,9,'g'], [13,8,'Q'], [12,7,'Q'], [11,6,'J'], [10,5,'g'], [9,5,'k'], [8,4,'g'], [7,4,'k'], [6,3,'k'], [5,3,'k'], [4,2,'k'], [3,2,'k'], [2,1,'k'], [1,1,'k']],
    bck: [[14,9,'g'], [13,8,'Q'], [12,7,'Q'], [11,7,'J'], [10,6,'g'], [9,5,'k'], [8,5,'g'], [7,4,'k'], [6,4,'k'], [5,3,'k'], [4,3,'k'], [3,2,'k'], [2,2,'k'], [1,2,'k']]
  },
  l3: { // Mid-rear pair (arches high up-back)
    fwd: [[16,9,'g'], [16,7,'Q'], [15,6,'Q'], [15,5,'J'], [14,4,'g'], [14,3,'k'], [13,2,'k'], [13,1,'k'], [13,0,'k']],
    mid: [[16,9,'g'], [15,7,'Q'], [15,6,'Q'], [14,5,'J'], [14,4,'g'], [13,3,'k'], [13,2,'k'], [12,1,'k'], [11,0,'k']],
    bck: [[16,9,'g'], [15,7,'Q'], [14,6,'Q'], [14,5,'J'], [13,4,'g'], [12,3,'k'], [12,2,'k'], [11,1,'k'], [10,1,'k']]
  },
  l2: { // Mid-front pair (arches high up-forward)
    fwd: [[18,9,'g'], [18,7,'Q'], [19,6,'Q'], [19,5,'J'], [20,4,'g'], [21,3,'k'], [21,2,'k'], [22,1,'k'], [23,1,'k']],
    mid: [[18,9,'g'], [18,7,'Q'], [18,6,'Q'], [19,5,'J'], [19,4,'g'], [20,3,'k'], [20,2,'k'], [21,1,'k'], [21,0,'k']],
    bck: [[18,9,'g'], [17,7,'Q'], [18,6,'Q'], [18,5,'J'], [18,4,'g'], [19,3,'k'], [19,2,'k'], [19,1,'k'], [19,0,'k']]
  },
  l1: { // Front hunting pair (reaches long forward-outward)
    fwd: [[20,9,'g'], [20,8,'Q'], [21,7,'Q'], [22,6,'J'], [23,5,'g'], [24,5,'k'], [25,4,'k']],
    mid: [[20,9,'g'], [21,8,'Q'], [21,7,'Q'], [22,6,'J'], [23,6,'g'], [24,5,'k'], [25,6,'k']],
    bck: [[20,9,'g'], [21,8,'Q'], [22,7,'Q'], [22,7,'J'], [23,7,'g'], [24,6,'k'], [25,7,'k']]
  }
};
const spiderPalpsE = {
  a: [[22,10,'g'], [23,10,'Q'], [24,10,'k'], [24,11,'k']],
  b: [[22,10,'g'], [23,9,'Q'], [24,9,'k'], [25,10,'k']]
};

const spiderBodySE = buildDiagBody(26, [
  { name: 'abdomen', u0: -5.3, ru: 5.2, rv: 5.0 },
  { name: 'link1', u0: -0.1, ru: 1.0, rv: 1.3 },
  { name: 'ceph', u0: 4.3, ru: 4.5, rv: 4.2 }
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part === 'link1') return 'g';
  if (it.part === 'abdomen') {
    if (av < 0.75 && it.u > -8.4 && it.u < -2.0) return 'J';
    const chev = Math.abs(((it.u + av * 0.72 + 20) % 2.8) - 1.4);
    if (av < 2.6 && chev < 0.30) return 'J';
    return av < 2.6 ? 'Q' : 'g';
  }
  if (av < 0.85) return 'J';
  if (av < 2.3) return 'g';
  return 'Q';
});
// Naturalistic dark wolf-spider eye cluster & fangs on SE front face
for (const [x, y, ch] of [
  [18, 17, '0'], [19, 17, '0'], [19, 18, 'J'], [20, 18, '0'],
  [20, 19, '0'], [21, 19, 'k']
]) {
  plot(spiderBodySE, x, y, ch);
  plot(spiderBodySE, y, x, ch);
}
plot(spiderBodySE, 19, 19, '0');
plot(spiderBodySE, 20, 20, '0');
plot(spiderBodySE, 21, 21, 'k');

// 8-connected continuous jointed SE legs (matched exact visual mass & clear separation!)
const spiderLegsSE = {
  l4: {
    fwd: [[15,10,'g'], [14,9,'Q'], [14,8,'Q'], [13,7,'J'], [12,6,'g'], [11,5,'k'], [10,4,'g'], [9,3,'k'], [8,2,'k'], [7,2,'k'], [6,1,'k'], [5,1,'k'], [4,0,'k']],
    mid: [[15,10,'g'], [14,9,'Q'], [13,8,'Q'], [13,7,'J'], [12,6,'g'], [11,5,'k'], [10,4,'g'], [9,4,'k'], [8,3,'k'], [7,2,'k'], [6,2,'k'], [5,1,'k'], [4,1,'k'], [3,0,'k']],
    bck: [[15,10,'g'], [14,9,'Q'], [13,8,'Q'], [12,7,'J'], [11,6,'g'], [10,6,'k'], [9,5,'g'], [8,4,'k'], [7,4,'k'], [6,3,'k'], [5,3,'k'], [4,2,'k'], [3,2,'k'], [2,1,'k']]
  },
  l3: {
    fwd: [[17,11,'g'], [17,10,'Q'], [18,9,'Q'], [19,8,'J'], [19,7,'g'], [20,6,'k'], [20,5,'k'], [21,4,'k'], [22,3,'k']],
    mid: [[17,11,'g'], [17,10,'Q'], [18,9,'Q'], [18,8,'J'], [19,7,'g'], [19,6,'k'], [20,5,'k'], [20,4,'k'], [21,3,'k']],
    bck: [[17,11,'g'], [16,10,'Q'], [17,9,'Q'], [17,8,'J'], [18,7,'g'], [18,6,'k'], [19,5,'k'], [19,4,'k'], [19,3,'k']]
  },
  l2: {
    fwd: [[18,13,'g'], [19,13,'Q'], [20,12,'Q'], [21,12,'J'], [22,11,'g'], [23,11,'k'], [24,11,'k'], [25,10,'k']],
    mid: [[18,13,'g'], [19,12,'Q'], [20,12,'Q'], [21,11,'J'], [22,11,'g'], [23,10,'k'], [24,10,'k'], [25,9,'k']],
    bck: [[18,13,'g'], [19,12,'Q'], [20,11,'Q'], [21,10,'J'], [22,10,'g'], [23,9,'k'], [24,9,'k'], [25,8,'k']]
  },
  l1: {
    fwd: [[20,15,'g'], [21,15,'Q'], [22,16,'Q'], [23,17,'J'], [24,18,'g'], [24,19,'k'], [25,20,'k'], [25,21,'k']],
    mid: [[20,15,'g'], [21,15,'Q'], [22,15,'Q'], [23,16,'J'], [24,17,'g'], [24,18,'k'], [25,19,'k'], [25,20,'k']],
    bck: [[20,15,'g'], [21,14,'Q'], [22,15,'Q'], [23,15,'J'], [24,16,'g'], [24,17,'k'], [25,18,'k'], [25,19,'k']]
  }
};
const spiderPalpsSE = {
  a: [[21,18,'g'], [22,19,'Q'], [22,20,'k'], [23,21,'k']],
  b: [[21,18,'g'], [22,18,'Q'], [23,19,'k'], [23,20,'k']]
};

const spiderBuiltE = buildSpiderE(26, 26, spiderBodyE, spiderLegsE, spiderPalpsE);
const spiderBuiltSE = buildSpiderSE(26, spiderBodySE, spiderLegsSE, spiderPalpsSE);
const spiderSprite = {
  w: 26, h: 26,
  e: spiderBuiltE.walk,
  se: spiderBuiltSE.walk,
  idle: spiderBuiltE.idle,
  idle_se: spiderBuiltSE.idle
};

// ============================================================================
// 13. LEAFCUTTER SOLDIER (22x22) — Matte mahogany major: HUGE notched heart head, THORAX SPINES, curved jaws
// ============================================================================
const leafSoldierBodyE = bodyFromTopHalf(22, 22, [
  '......................', // 0
  '......................', // 1
  '......................', // 2
  '......................', // 3
  '......................', // 4
  '.............kkk......', // 5   HUGE bilobed heart-shaped major head lobe!
  '............kuUUkk....', // 6
  '........v.v.kuUUvUk...', // 7   CRISP THORAX SPINES (v) sticking out above thorax!
  '..kkkk.kkkkkkuUvUvkk..', // 8   compact mahogany gaster + solid spiny thorax + huge head
  '.kuUUukkuUUukuUUvUUvUk', // 9   curved protruding leaf-cutting mandibles
  'kuUvvUuUuUvvuuUUvvUu..'  // 10  notched heart-head back + open mandible gap at x=20..21
]);
plot(leafSoldierBodyE, 20, 8, 'k'); plot(leafSoldierBodyE, 20, 13, 'k');
plot(leafSoldierBodyE, 21, 9, 'k'); plot(leafSoldierBodyE, 21, 12, 'k');

const leafSoldierLegsE = {
  back: {
    fwd: [[8,7,'u'], [7,5,'k'], [6,4,'k'], [4,3,'k'], [3,2,'k'], [2,1,'k']],
    mid: [[8,7,'u'], [7,5,'k'], [5,4,'k'], [4,3,'k'], [2,2,'k'], [1,1,'k']],
    bck: [[8,7,'u'], [6,5,'k'], [5,4,'k'], [3,3,'k'], [2,2,'k'], [0,1,'k']]
  },
  middle: {
    fwd: [[10,7,'u'], [10,5,'k'], [11,3,'k'], [11,2,'k'], [12,0,'k']],
    mid: [[9,7,'u'], [9,5,'k'], [9,3,'k'], [10,2,'k'], [10,0,'k']],
    bck: [[9,7,'u'], [9,5,'k'], [8,3,'k'], [8,2,'k'], [7,0,'k']]
  },
  front: {
    fwd: [[11,7,'u'], [12,5,'k'], [14,3,'k'], [16,2,'k'], [17,1,'k']],
    mid: [[11,7,'u'], [12,5,'k'], [13,3,'k'], [15,2,'k'], [16,1,'k']],
    bck: [[11,7,'u'], [11,5,'k'], [12,3,'k'], [14,2,'k'], [15,1,'k']]
  }
};
const leafSoldierAntE = {
  a: [[18,7,'u'], [19,6,'k'], [20,5,'k'], [21,6,'k']],
  b: [[18,7,'u'], [19,6,'k'], [20,4,'k'], [21,5,'k']]
};

const leafSoldierBodySE = buildDiagBody(22, [
  { name: 'gaster', u0: -6.7, ru: 3.5, rv: 3.4 },
  { name: 'link1', u0: -3.1, ru: 1.0, rv: 1.2 },
  { name: 'thorax', u0: -0.6, ru: 2.9, rv: 3.2 },
  { name: 'link2', u0: 2.2, ru: 1.0, rv: 1.5 },
  { name: 'head', u0: 5.4, ru: 4.0, rv: 5.6 } // HUGE heart-shaped leafcutter major head!
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'u';
  if (it.part === 'gaster') return av < 1.0 ? 'v' : av < 2.1 ? 'U' : 'u';
  if (it.part === 'thorax') return av < 1.0 ? 'v' : av < 2.2 ? 'U' : 'u';
  return av < 1.3 && Math.abs(it.u - 5.4) < 2.2 ? 'v' : av < 3.7 ? 'U' : 'u';
});
// Deep heart-notch indent at rear centerline of head + CRISP THORAX SPINES ('v') rooted cleanly (zero holes!)
plot(leafSoldierBodySE, 12, 12, 'k');
plot(leafSoldierBodySE, 11, 7, 'v'); plot(leafSoldierBodySE, 7, 11, 'v');
plot(leafSoldierBodySE, 13, 9, 'v'); plot(leafSoldierBodySE, 9, 13, 'v');
plot(leafSoldierBodySE, 12, 8, 'u'); plot(leafSoldierBodySE, 8, 12, 'u');
plot(leafSoldierBodySE, 18, 18, '.'); plot(leafSoldierBodySE, 19, 19, '.');
for (const [x, y, ch] of [
  [18, 16, 'U'], [19, 16, 'v'], [20, 16, 'k'],
  [19, 17, 'v'], [20, 17, 'k'], [20, 18, 'k']
]) {
  plot(leafSoldierBodySE, x, y, ch);
  plot(leafSoldierBodySE, y, x, ch);
}

const leafSoldierLegsSE = {
  back: {
    fwd: [[10,7,'u'], [9,4,'k'], [8,2,'k'], [6,1,'k'], [5,0,'k']],
    mid: [[10,7,'u'], [9,4,'k'], [7,2,'k'], [6,1,'k'], [4,0,'k']],
    bck: [[10,7,'u'], [8,4,'k'], [6,2,'k'], [5,1,'k'], [3,0,'k']]
  },
  middle: {
    fwd: [[11,7,'u'], [12,5,'k'], [14,4,'k'], [16,3,'k'], [17,2,'k']],
    mid: [[11,7,'u'], [12,5,'k'], [13,4,'k'], [15,3,'k'], [16,1,'k']],
    bck: [[11,7,'u'], [12,5,'k'], [13,3,'k'], [14,2,'k'], [15,1,'k']]
  },
  front: {
    fwd: [[12,8,'u'], [15,8,'k'], [17,8,'k'], [19,8,'k'], [20,9,'k']],
    mid: [[12,8,'u'], [14,7,'k'], [16,7,'k'], [18,7,'k'], [20,8,'k']],
    bck: [[12,8,'u'], [14,7,'k'], [16,6,'k'], [18,6,'k'], [19,7,'k']]
  }
};
const leafSoldierAntSE = {
  a: [[18,12,'u'], [19,11,'k'], [20,12,'k'], [21,13,'k'], [21,14,'k']],
  b: [[18,12,'u'], [19,11,'k'], [20,11,'k'], [21,12,'k'], [21,13,'k']]
};

const leafcutterSoldierSprite = {
  w: 22, h: 22,
  e: buildTripodE(22, 22, leafSoldierBodyE, leafSoldierLegsE, leafSoldierAntE, 'k', 'k'),
  se: buildTripodSE(22, leafSoldierBodySE, leafSoldierLegsSE, leafSoldierAntSE, 'k', 'k'),
  idle: buildIdleE(22, 22, leafSoldierBodyE, leafSoldierLegsE, leafSoldierAntE, 'k', 'k'),
  idle_se: buildIdleSE(22, leafSoldierBodySE, leafSoldierLegsSE, leafSoldierAntSE, 'k', 'k')
};

// ============================================================================
// 14. FIRE SOLDIER (22x22) — Copper-red big head & thorax, 2-node waist, DARK soot-brown gaster
// ============================================================================
const fireSoldierBodyE = bodyFromTopHalf(22, 22, [
  '......................', // 0
  '......................', // 1
  '......................', // 2
  '......................', // 3
  '......................', // 4
  '......................', // 5
  '.............kkkkk....', // 6   big glossy copper-red fire-ant major head
  '............krffFFk...', // 7
  '..kkkk...kkkkrfFFfkk..', // 8   DARK soot gaster x=1..5 + 2-node waist + copper thorax + big copper head
  '.kKKKKk.krffkrfFMFfFMk', // 9   strong copper jaws with crisp dark tips
  'kKdbbdKrfFFfrfFMMFf...'  // 10  DARK gaster (K/d/b, never orange!) + bright copper head/thorax
]);
plot(fireSoldierBodyE, 20, 8, 'k'); plot(fireSoldierBodyE, 20, 13, 'k');
plot(fireSoldierBodyE, 21, 9, 'k'); plot(fireSoldierBodyE, 21, 12, 'k');
plot(fireSoldierBodyE, 7, 9, 'k'); plot(fireSoldierBodyE, 7, 12, 'k');

const fireSoldierLegsE = JSON.parse(JSON.stringify(soldierLegsE));
const fireSoldierAntE = JSON.parse(JSON.stringify(soldierAntE));

const fireSoldierBodySE = buildDiagBody(22, [
  { name: 'gaster', u0: -6.7, ru: 3.6, rv: 3.5 },
  { name: 'link1', u0: -2.9, ru: 1.2, rv: 1.1 },
  { name: 'thorax', u0: -0.3, ru: 2.7, rv: 3.0 },
  { name: 'link2', u0: 2.4, ru: 1.0, rv: 1.5 },
  { name: 'head', u0: 5.6, ru: 3.7, rv: 5.0 }
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part === 'gaster') return av < 0.85 && Math.abs(it.u + 6.7) < 1.5 ? 'b' : av < 1.6 ? 'd' : 'K';
  if (it.part.startsWith('link')) return 'r';
  if (it.part === 'thorax') return av < 1.05 ? 'F' : av < 2.2 ? 'f' : 'r';
  return av < 1.0 && Math.abs(it.u - 5.6) < 2.0 ? 'M' : av < 2.2 ? 'F' : av < 3.7 ? 'f' : 'r';
});
plot(fireSoldierBodySE, 18, 18, '.'); plot(fireSoldierBodySE, 19, 19, '.');
for (const [x, y, ch] of [
  [18, 16, 'f'], [19, 16, 'F'], [20, 16, 'k'],
  [19, 17, 'M'], [20, 17, 'k'], [20, 18, 'k']
]) {
  plot(fireSoldierBodySE, x, y, ch);
  plot(fireSoldierBodySE, y, x, ch);
}

const fireSoldierLegsSE = JSON.parse(JSON.stringify(soldierLegsSE));
const fireSoldierAntSE = JSON.parse(JSON.stringify(soldierAntSE));

const fireSoldierSprite = {
  w: 22, h: 22,
  e: buildTripodE(22, 22, fireSoldierBodyE, fireSoldierLegsE, fireSoldierAntE, 'k', 'k'),
  se: buildTripodSE(22, fireSoldierBodySE, fireSoldierLegsSE, fireSoldierAntSE, 'k', 'k'),
  idle: buildIdleE(22, 22, fireSoldierBodyE, fireSoldierLegsE, fireSoldierAntE, 'k', 'k'),
  idle_se: buildIdleSE(22, fireSoldierBodySE, fireSoldierLegsSE, fireSoldierAntSE, 'k', 'k')
};

// ============================================================================
// 15. LEAFCUTTER QUEEN (30x30) — Matte mahogany queen: banded mahogany gaster, spiny wing-scar thorax, heart head
// ============================================================================
const leafQueenBodyE = bodyFromTopHalf(30, 30, [
  '..............................', // 0
  '..............................', // 1
  '..............................', // 2
  '..............................', // 3
  '..............................', // 4
  '..............................', // 5
  '..............................', // 6
  '..............................', // 7
  '..............................', // 8
  '....kkkkkkkk.....v..v.........', // 9   HUGE mahogany gaster + subtle leafcutter pronotal spine tips (v)!
  '..kkquuquuqukk...kkkkkk.......', // 10  BROAD BULKY MAHOGANY THORAX
  '.kquUUuUUuUUquk.kuUUUuuK......', // 11
  '.kqUUuUUuUUuUUk.kukvpUuk.kkk..', // 12  wing scar (kvp) + slightly wider heart-notched royal leafcutter head
  'kqUUuUvvUuUvvUukkuUvvUuuKuUuk.', // 13
  'kqUUvvvUvvvUvvquukUvvvUUuuUvvk'  // 14  matte mahogany centerline sheen
]);
plot(leafQueenBodyE, 15, 13, 'k'); plot(leafQueenBodyE, 15, 16, 'k');
plot(leafQueenBodyE, 15, 14, 'u'); plot(leafQueenBodyE, 15, 15, 'u');
plot(leafQueenBodyE, 23, 11, 'k'); plot(leafQueenBodyE, 23, 18, 'k');
plot(leafQueenBodyE, 24, 13, 'k'); plot(leafQueenBodyE, 24, 16, 'k');
plot(leafQueenBodyE, 24, 14, 'u'); plot(leafQueenBodyE, 24, 15, 'u');
plot(leafQueenBodyE, 28, 13, 'k'); plot(leafQueenBodyE, 28, 16, 'k');
plot(leafQueenBodyE, 29, 14, 'k'); plot(leafQueenBodyE, 29, 15, 'k');

const leafQueenLegsE = JSON.parse(JSON.stringify(queenLegsE));
remapPts(leafQueenLegsE, { d: 'u' });
const leafQueenAntE = JSON.parse(JSON.stringify(queenAntE));
remapPts(leafQueenAntE, { d: 'u' });

const leafQueenBodySE = buildDiagBody(30, [
  { name: 'gaster', u0: -7.4, ru: 7.4, rv: 6.5 },
  { name: 'link1', u0: 0.4, ru: 1.5, rv: 1.6 },
  { name: 'thorax', u0: 5.0, ru: 4.5, rv: 5.6 },
  { name: 'link2', u0: 9.8, ru: 1.3, rv: 1.6 },
  { name: 'head', u0: 12.2, ru: 2.8, rv: 3.7 }
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'u';
  if (it.part === 'gaster') {
    const band = (Math.floor(it.u + 20) % 3) === 0;
    if (av < 1.1) return band ? 'U' : 'v';
    if (av < 2.6) return band ? 'u' : 'U';
    if (av < 4.5) return band ? 'q' : 'u';
    return 'q';
  }
  if (it.part === 'thorax') {
    if (av < 1.1) return 'v';
    if (av < 3.6) return 'U';
    return 'u';
  }
  return av < 1.1 ? 'v' : av < 2.2 ? 'U' : 'u';
});
// Symmetrical wing-scar sockets + pronotal shoulder spines ('v') on leafcutter queen SE
for (const [x, y, ch] of [
  [20, 15, 'k'], [21, 16, 'k'], [20, 16, 'v'], [19, 15, 'p'],
  [21, 13, 'v'], [23, 15, 'v']
]) {
  plot(leafQueenBodySE, x, y, ch);
  plot(leafQueenBodySE, y, x, ch);
}
plot(leafQueenBodySE, 25, 25, 'k'); plot(leafQueenBodySE, 26, 25, 'k'); plot(leafQueenBodySE, 25, 26, 'k');

const leafQueenLegsSE = JSON.parse(JSON.stringify(queenLegsSE));
remapPts(leafQueenLegsSE, { d: 'u' });
const leafQueenAntSE = JSON.parse(JSON.stringify(queenAntSE));
remapPts(leafQueenAntSE, { d: 'u' });

const leafcutterQueenSprite = {
  w: 30, h: 30,
  e: buildTripodE(30, 30, leafQueenBodyE, leafQueenLegsE, leafQueenAntE, 'k', 'k'),
  se: buildTripodSE(30, leafQueenBodySE, leafQueenLegsSE, leafQueenAntSE, 'k', 'k'),
  idle: buildIdleE(30, 30, leafQueenBodyE, leafQueenLegsE, leafQueenAntE, 'k', 'k'),
  idle_se: buildIdleSE(30, leafQueenBodySE, leafQueenLegsSE, leafQueenAntSE, 'k', 'k')
};

// ============================================================================
// 16. FIRE QUEEN (30x30) — Vivid copper-red head & bulky wing-scar thorax + HUGE DARK soot-brown gaster
// ============================================================================
const fireQueenBodyE = bodyFromTopHalf(30, 30, [
  '..............................', // 0
  '..............................', // 1
  '..............................', // 2
  '..............................', // 3
  '..............................', // 4
  '..............................', // 5
  '..............................', // 6
  '..............................', // 7
  '..............................', // 8
  '....kkkkkkkk..................', // 9   HUGE DARK soot-brown banded gaster (never orange!)
  '..kkKKdKKdKKkk...kkkkkk.......', // 10  BROAD BULKY VIVID COPPER-RED THORAX
  '.kKKddKddKddKKk.krrffrrk......', // 11
  '.kKddKddKddKddk.krkFpfrk.kkk..', // 12  wing scar (kFp) on bright copper thorax + copper royal head
  'kKddKdbbdKdbbdKkkfrFFfrrkrfk..', // 13
  'kKddbbaabbbaabKrrkrFFMFrfrfFfk'  // 14  glossy dark gaster sheen + radiant copper thorax/head
]);
plot(fireQueenBodyE, 15, 13, 'k'); plot(fireQueenBodyE, 15, 16, 'k');
plot(fireQueenBodyE, 15, 14, 'r'); plot(fireQueenBodyE, 15, 15, 'r');
plot(fireQueenBodyE, 24, 13, 'k'); plot(fireQueenBodyE, 24, 16, 'k');
plot(fireQueenBodyE, 24, 14, 'r'); plot(fireQueenBodyE, 24, 15, 'r');
plot(fireQueenBodyE, 28, 13, 'k'); plot(fireQueenBodyE, 28, 16, 'k');
plot(fireQueenBodyE, 29, 14, 'k'); plot(fireQueenBodyE, 29, 15, 'k');

const fireQueenLegsE = JSON.parse(JSON.stringify(queenLegsE));
remapPts(fireQueenLegsE, { d: 'r' });
const fireQueenAntE = JSON.parse(JSON.stringify(queenAntE));
remapPts(fireQueenAntE, { d: 'r' });

const fireQueenBodySE = buildDiagBody(30, [
  { name: 'gaster', u0: -7.4, ru: 7.4, rv: 6.5 },
  { name: 'link1', u0: 0.4, ru: 1.5, rv: 1.5 },
  { name: 'thorax', u0: 5.0, ru: 4.5, rv: 5.6 },
  { name: 'link2', u0: 9.8, ru: 1.3, rv: 1.6 },
  { name: 'head', u0: 12.2, ru: 2.7, rv: 3.3 }
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'r';
  if (it.part === 'gaster') {
    const band = (Math.floor(it.u + 20) % 3) === 0;
    if (av < 0.85) return band ? 'b' : 'a';
    if (av < 2.2) return band ? 'd' : 'b';
    if (av < 4.2) return band ? 'K' : 'd';
    return 'K';
  }
  if (it.part === 'thorax') {
    if (av < 0.9) return 'M';
    if (av < 2.2) return 'F';
    if (av < 3.9) return 'f';
    return 'r';
  }
  return av < 0.9 ? 'M' : av < 1.8 ? 'F' : 'f';
});
for (const [x, y, ch] of [
  [20, 15, 'k'], [21, 16, 'k'], [20, 16, 'F'], [19, 15, 'p']
]) {
  plot(fireQueenBodySE, x, y, ch);
  plot(fireQueenBodySE, y, x, ch);
}
plot(fireQueenBodySE, 25, 25, 'k'); plot(fireQueenBodySE, 26, 25, 'k'); plot(fireQueenBodySE, 25, 26, 'k');

const fireQueenLegsSE = JSON.parse(JSON.stringify(queenLegsSE));
remapPts(fireQueenLegsSE, { d: 'r' });
const fireQueenAntSE = JSON.parse(JSON.stringify(queenAntSE));
remapPts(fireQueenAntSE, { d: 'r' });

const fireQueenSprite = {
  w: 30, h: 30,
  e: buildTripodE(30, 30, fireQueenBodyE, fireQueenLegsE, fireQueenAntE, 'k', 'k'),
  se: buildTripodSE(30, fireQueenBodySE, fireQueenLegsSE, fireQueenAntSE, 'k', 'k'),
  idle: buildIdleE(30, 30, fireQueenBodyE, fireQueenLegsE, fireQueenAntE, 'k', 'k'),
  idle_se: buildIdleSE(30, fireQueenBodySE, fireQueenLegsSE, fireQueenAntSE, 'k', 'k')
};

// ============================================================================
// 17. HONEYPOT WORKER (18x18) — Myrmecocystus golden-amber worker:
// c/h/L/a head & slender thorax, d crisp legs/outline, warm amber-banded gaster with d/b stripes
// ============================================================================
const honeypotWorkerBodyE = bodyFromTopHalf(18, 18, [
  '..................', // 0
  '..................', // 1
  '..................', // 2
  '..................', // 3
  '..................', // 4
  '..................', // 5
  '.ddddd.......dd...', // 6   plump amber gaster x=1..5, oval head x=13..14
  'ddhdhcd..ddd.dchd.', // 7   dark d/b tergite stripes at x=1,3 + honey sheen; slender thorax x=9..11
  'dbAbLhaccLLcachLhd'  // 8   glowing A/L honey-gold gaster bands + slender c/L thorax + golden head
]);

const honeypotWorkerLegsE = {
  back: {
    fwd: [[8,6,'c'], [7,5,'d'], [6,4,'d'], [5,3,'d'], [4,2,'d']],
    mid: [[8,6,'c'], [6,5,'d'], [5,4,'d'], [4,3,'d'], [3,2,'d']],
    bck: [[8,6,'c'], [6,5,'d'], [4,4,'d'], [3,3,'d'], [2,2,'d']]
  },
  middle: {
    fwd: [[9,6,'c'], [10,5,'d'], [10,4,'d'], [11,3,'d'], [11,1,'d']],
    mid: [[9,6,'c'], [9,5,'d'], [9,4,'d'], [9,3,'d'], [10,1,'d']],
    bck: [[9,6,'c'], [8,5,'d'], [8,4,'d'], [8,3,'d'], [7,1,'d']]
  },
  front: {
    fwd: [[10,6,'c'], [11,5,'d'], [12,4,'d'], [14,3,'d'], [15,2,'d']],
    mid: [[10,6,'c'], [11,5,'d'], [12,4,'d'], [13,3,'d'], [14,2,'d']],
    bck: [[10,6,'c'], [10,5,'d'], [11,4,'d'], [12,3,'d'], [13,2,'d']]
  }
};
const honeypotWorkerAntE = {
  a: [[15,6,'c'], [16,5,'d'], [16,4,'d'], [17,5,'d']],
  b: [[15,6,'c'], [16,5,'d'], [17,4,'d'], [17,5,'d']]
};

const honeypotWorkerBodySE = buildDiagBody(18, [
  { name: 'gaster', u0: -5.3, ru: 3.9, rv: 3.5 },
  { name: 'link1', u0: -1.5, ru: 1.1, rv: 0.9 },
  { name: 'thorax', u0: 1.0, ru: 2.6, rv: 2.4 },
  { name: 'link2', u0: 3.5, ru: 0.9, rv: 0.9 },
  { name: 'head', u0: 6.0, ru: 2.7, rv: 2.9 }
], 'd', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'a';
  if (it.part === 'gaster') {
    const stripe = Math.abs(it.u + 6.1) < 0.68 || Math.abs(it.u + 3.6) < 0.65;
    if (stripe) return av < 1.15 ? 'b' : 'd';
    if (it.u > -3.6) return av < 0.95 ? 'L' : av < 2.0 ? 'h' : 'c';
    return av < 0.95 ? 'A' : av < 2.0 ? 'h' : 'c';
  }
  if (it.part === 'thorax') return av < 0.9 ? 'L' : av < 1.6 ? 'h' : 'c';
  return av < 0.85 ? 'L' : av < 1.8 ? 'h' : 'c';
});
plot(honeypotWorkerBodySE, 15, 15, 'd');

const honeypotWorkerLegsSE = {
  back: {
    fwd: [[10,7,'c'], [8,4,'d'], [7,3,'d'], [6,2,'d'], [5,1,'d']],
    mid: [[10,7,'c'], [8,4,'d'], [7,2,'d'], [6,1,'d'], [4,1,'d']],
    bck: [[10,7,'c'], [7,4,'d'], [6,2,'d'], [5,1,'d'], [3,0,'d']]
  },
  middle: {
    fwd: [[10,7,'c'], [11,5,'d'], [12,4,'d'], [13,4,'d'], [14,3,'d']],
    mid: [[10,7,'c'], [11,5,'d'], [12,4,'d'], [13,3,'d'], [14,2,'d']],
    bck: [[10,7,'c'], [10,5,'d'], [11,4,'d'], [12,3,'d'], [13,1,'d']]
  },
  front: {
    fwd: [[11,8,'c'], [13,8,'d'], [14,8,'d'], [15,8,'d'], [16,9,'d']],
    mid: [[11,8,'c'], [13,7,'d'], [14,7,'d'], [15,7,'d'], [16,8,'d']],
    bck: [[11,8,'c'], [13,7,'d'], [14,6,'d'], [15,6,'d'], [16,7,'d']]
  }
};
const honeypotWorkerAntSE = {
  a: [[15,12,'c'], [16,12,'d'], [17,13,'d'], [17,14,'d']],
  b: [[15,12,'c'], [16,11,'d'], [17,12,'d'], [17,13,'d']]
};

const honeypotWorkerSprite = {
  w: 18, h: 18,
  e: buildTripodE(18, 18, honeypotWorkerBodyE, honeypotWorkerLegsE, honeypotWorkerAntE, 'd', 'd'),
  se: buildTripodSE(18, honeypotWorkerBodySE, honeypotWorkerLegsSE, honeypotWorkerAntSE, 'd', 'd'),
  idle: buildIdleE(18, 18, honeypotWorkerBodyE, honeypotWorkerLegsE, honeypotWorkerAntE, 'd', 'd'),
  idle_se: buildIdleSE(18, honeypotWorkerBodySE, honeypotWorkerLegsSE, honeypotWorkerAntSE, 'd', 'd')
};

// ============================================================================
// 18. HONEYPOT SOLDIER (22x22) — Tall golden-russet Myrmecocystus major:
// R/c/h/L broad head & protruding curved mandibles, solid thorax (zero gaps), golden-banded gaster
// ============================================================================
const honeypotSoldierBodyE = bodyFromTopHalf(22, 22, [
  '......................', // 0
  '......................', // 1
  '......................', // 2
  '......................', // 3
  '......................', // 4
  '......................', // 5
  '.............ddddd....', // 6   tall broad golden-russet major head lobe
  '............dRccchd...', // 7
  '..dddd..dddddRchhhdd..', // 8   amber-banded gaster + SOLID thorax + broad R/c/h/L head
  '.dchbhdcdchcdRchLLcRhd', // 9   solid petiole/thorax (ZERO holes!) + protruding curved mandibles
  'dcAbALhacLLcadhLLLhd..'  // 10  honey-gold banded gaster + golden centerline + open jaw gap x=20..21
]);
plot(honeypotSoldierBodyE, 20, 8, 'd'); plot(honeypotSoldierBodyE, 20, 13, 'd');
plot(honeypotSoldierBodyE, 21, 9, 'k'); plot(honeypotSoldierBodyE, 21, 12, 'k');

const honeypotSoldierLegsE = JSON.parse(JSON.stringify(soldierLegsE));
remapPts(honeypotSoldierLegsE, { k: 'd', r: 'c' });
const honeypotSoldierAntE = JSON.parse(JSON.stringify(soldierAntE));
remapPts(honeypotSoldierAntE, { k: 'd', r: 'c' });

const honeypotSoldierBodySE = buildDiagBody(22, [
  { name: 'gaster', u0: -6.7, ru: 3.6, rv: 3.5 },
  { name: 'link1', u0: -3.0, ru: 1.1, rv: 1.3 },
  { name: 'thorax', u0: -0.5, ru: 2.8, rv: 3.2 },
  { name: 'link2', u0: 2.3, ru: 1.1, rv: 1.6 },
  { name: 'head', u0: 5.5, ru: 3.8, rv: 5.1 }
], 'd', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'a';
  if (it.part === 'gaster') {
    const stripe = Math.abs(it.u + 7.9) < 0.65 || Math.abs(it.u + 5.4) < 0.65;
    if (stripe) return av < 1.2 ? 'b' : 'd';
    if (it.u > -5.4) return av < 1.0 ? 'L' : av < 2.2 ? 'h' : 'c';
    return av < 1.0 ? 'A' : av < 2.2 ? 'h' : 'c';
  }
  if (it.part === 'thorax') return av < 1.05 ? 'L' : av < 2.2 ? 'h' : 'c';
  return av < 1.1 && Math.abs(it.u - 5.5) < 2.1 ? 'L' : av < 2.3 ? 'h' : av < 3.7 ? 'c' : 'R';
});
plot(honeypotSoldierBodySE, 18, 18, '.'); plot(honeypotSoldierBodySE, 19, 19, '.');
for (const [x, y, ch] of [
  [18, 16, 'R'], [19, 16, 'h'], [20, 16, 'd'],
  [19, 17, 'h'], [20, 17, 'd'], [20, 18, 'k']
]) {
  plot(honeypotSoldierBodySE, x, y, ch);
  plot(honeypotSoldierBodySE, y, x, ch);
}

const honeypotSoldierLegsSE = JSON.parse(JSON.stringify(soldierLegsSE));
remapPts(honeypotSoldierLegsSE, { k: 'd', r: 'c' });
const honeypotSoldierAntSE = JSON.parse(JSON.stringify(soldierAntSE));
remapPts(honeypotSoldierAntSE, { k: 'd', r: 'c' });

const honeypotSoldierSprite = {
  w: 22, h: 22,
  e: buildTripodE(22, 22, honeypotSoldierBodyE, honeypotSoldierLegsE, honeypotSoldierAntE, 'd', 'd'),
  se: buildTripodSE(22, honeypotSoldierBodySE, honeypotSoldierLegsSE, honeypotSoldierAntSE, 'd', 'd'),
  idle: buildIdleE(22, 22, honeypotSoldierBodyE, honeypotSoldierLegsE, honeypotSoldierAntE, 'd', 'd'),
  idle_se: buildIdleSE(22, honeypotSoldierBodySE, honeypotSoldierLegsSE, honeypotSoldierAntSE, 'd', 'd')
};

// ============================================================================
// 19. HONEYPOT QUEEN (30x30) — Royal amber-chestnut queen:
// q/b/c/h/L, broad thorax with wing-scar sockets, huge golden-amber banded gaster
// ============================================================================
const honeypotQueenBodyE = bodyFromTopHalf(30, 30, [
  '..............................', // 0
  '..............................', // 1
  '..............................', // 2
  '..............................', // 3
  '..............................', // 4
  '..............................', // 5
  '..............................', // 6
  '..............................', // 7
  '..............................', // 8
  '....kkkkkkkk..................', // 9   HUGE golden-amber & royal chestnut banded gaster
  '..kkqchqbchqkk...kkkkkk.......', // 10  BROAD royal amber-chestnut thorax x=16..23
  '.kqchhqbcchhhqk.kdbcccbdk.....', // 11
  '.kqhLLqbcLLhhck.kdkLpbdk.kkk..', // 12  WING SCAR (kLp) in dark socket + royal amber-chestnut head
  'kqhLLhqbhLLLhhqkkdcLLcbdkdchk.', // 13
  'kqhLLhbhcLLLLhqddkcLLLcbddchLk'  // 14  luminous honey-gold gaster bands & royal centerline sheen
]);
// Keep thorax outer edge aligned to x=16..23 so leg attachments & silhouette match queen proportions cleanly
plot(honeypotQueenBodyE, 24, 11, '.'); plot(honeypotQueenBodyE, 24, 18, '.');
plot(honeypotQueenBodyE, 23, 11, 'k'); plot(honeypotQueenBodyE, 23, 18, 'k');
plot(honeypotQueenBodyE, 22, 11, 'd'); plot(honeypotQueenBodyE, 22, 18, 'd');
plot(honeypotQueenBodyE, 15, 13, 'k'); plot(honeypotQueenBodyE, 15, 16, 'k');
plot(honeypotQueenBodyE, 15, 14, 'b'); plot(honeypotQueenBodyE, 15, 15, 'b');
plot(honeypotQueenBodyE, 24, 13, 'k'); plot(honeypotQueenBodyE, 24, 16, 'k');
plot(honeypotQueenBodyE, 24, 14, 'b'); plot(honeypotQueenBodyE, 24, 15, 'b');
plot(honeypotQueenBodyE, 28, 13, 'k'); plot(honeypotQueenBodyE, 28, 16, 'k');
plot(honeypotQueenBodyE, 29, 14, 'k'); plot(honeypotQueenBodyE, 29, 15, 'k');

const honeypotQueenLegsE = JSON.parse(JSON.stringify(queenLegsE));
remapPts(honeypotQueenLegsE, { k: 'd', d: 'c' });
const honeypotQueenAntE = JSON.parse(JSON.stringify(queenAntE));
remapPts(honeypotQueenAntE, { k: 'd', d: 'c' });

const honeypotQueenBodySE = buildDiagBody(30, [
  { name: 'gaster', u0: -7.4, ru: 7.5, rv: 6.7 },
  { name: 'link1', u0: 0.4, ru: 1.5, rv: 1.6 },
  { name: 'thorax', u0: 5.0, ru: 4.5, rv: 5.7 },
  { name: 'link2', u0: 9.8, ru: 1.3, rv: 1.6 },
  { name: 'head', u0: 12.2, ru: 2.7, rv: 3.4 }
], 'k', (it) => {
  const av = Math.abs(it.v);
  if (it.part.startsWith('link')) return 'b';
  if (it.part === 'gaster') {
    const band = (Math.floor(it.u + 20) % 4) === 0;
    if (band) return av < 1.6 ? 'b' : 'q';
    if (av < 1.2) return 'L';
    if (av < 2.8) return 'h';
    if (av < 4.6) return 'c';
    return 'b';
  }
  if (it.part === 'thorax') {
    if (av < 1.1) return 'L';
    if (av < 2.4) return 'h';
    if (av < 4.0) return 'c';
    return 'b';
  }
  return av < 1.0 ? 'L' : av < 1.9 ? 'h' : 'c';
});
// Symmetrical pale golden wing-scar sockets on broad thorax shoulders
for (const [x, y, ch] of [
  [20, 15, 'k'], [21, 16, 'k'], [20, 16, 'L'], [19, 15, 'p']
]) {
  plot(honeypotQueenBodySE, x, y, ch);
  plot(honeypotQueenBodySE, y, x, ch);
}
plot(honeypotQueenBodySE, 25, 25, 'k'); plot(honeypotQueenBodySE, 26, 25, 'k'); plot(honeypotQueenBodySE, 25, 26, 'k');

const honeypotQueenLegsSE = JSON.parse(JSON.stringify(queenLegsSE));
remapPts(honeypotQueenLegsSE, { k: 'd', d: 'c' });
const honeypotQueenAntSE = JSON.parse(JSON.stringify(queenAntSE));
remapPts(honeypotQueenAntSE, { k: 'd', d: 'c' });

const honeypotQueenSprite = {
  w: 30, h: 30,
  e: buildTripodE(30, 30, honeypotQueenBodyE, honeypotQueenLegsE, honeypotQueenAntE, 'd', 'd'),
  se: buildTripodSE(30, honeypotQueenBodySE, honeypotQueenLegsSE, honeypotQueenAntSE, 'd', 'd'),
  idle: buildIdleE(30, 30, honeypotQueenBodyE, honeypotQueenLegsE, honeypotQueenAntE, 'd', 'd'),
  idle_se: buildIdleSE(30, honeypotQueenBodySE, honeypotQueenLegsSE, honeypotQueenAntSE, 'd', 'd')
};

const ANT_SPRITES = {
  worker: workerSprite,
  callow: callowSprite,
  soldier: soldierSprite,
  queen: queenSprite,
  rival_worker: rivalWorkerSprite,
  rival_soldier: rivalSoldierSprite,
  beetle: beetleSprite,
  alate: alateSprite,
  leafcutter_worker: leafcutterSprite,
  fire_worker: fireSprite,
  worm: wormSprite,
  spider: spiderSprite,
  leafcutter_soldier: leafcutterSoldierSprite,
  fire_soldier: fireSoldierSprite,
  leafcutter_queen: leafcutterQueenSprite,
  fire_queen: fireQueenSprite,
  honeypot_worker: honeypotWorkerSprite,
  honeypot_soldier: honeypotSoldierSprite,
  honeypot_queen: honeypotQueenSprite
};

module.exports = { ANT_SPRITES };
