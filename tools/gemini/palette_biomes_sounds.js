// Palette (<= 64 colors), Biome terrain colors, and 28 warm field-naturalist sound recipes
// for Ant Colony Simulation asset pack v3 (format: "antsim-assets/3", res: 2).

const PALETTE = {
  // Outlines & Neutrals (6)
  k: '#170c06', // deep walnut-black crisp outline
  K: '#26140f', // dark soot-brown (fire ant dark gaster, crater inner shaft)
  '0': '#060302', // pitch burrow pit
  N: '#171d2b', // cool charcoal-navy (rival outline / rival shaft wall)
  o: '#565452', // cool slate-grey dark (rival rim shade / refuse)
  O: '#8d8c88', // cool slate-grey mid (rival rim / refuse fleck)

  // Harvester Worker & Queen — warm espresso to glossy honey sheen (5)
  d: '#381e10', // dark espresso chitin
  b: '#6e3b1c', // rich warm chestnut base
  a: '#9c582b', // warm caramel-amber sheen (center-line highlight, pops underground)
  h: '#d49452', // glossy honey-ochre specular glint
  q: '#4d1b0f', // deep royal mahogany (queen gaster bands)

  // Callow — warm pale translucent-looking amber (3)
  c: '#ad6d2a', // soft amber-brown edge
  C: '#d69642', // warm golden-amber base
  L: '#f7d486', // pale luminous amber highlight

  // Soldier — bold reddish-brown major (4)
  r: '#6e1a0d', // deep russet shadow
  R: '#9e3118', // brick-reddish-brown base
  m: '#d65d31', // copper-terracotta center highlight
  M: '#f29f68', // warm copper-peach specular

  // Leafcutter — matte earthy mahogany with thorax spines (3)
  u: '#5a2219', // dark matte mahogany
  U: '#853a26', // earthy terracotta-mahogany base
  v: '#b56345', // dusty warm clay highlight (matte)

  // Fire Ant — copper-red head/thorax (uses K/d for DARK gaster!) (2)
  f: '#c23f14', // vivid copper-red head/thorax base
  F: '#ed742d', // bright burnt-orange copper sheen

  // Rival Species — cool blue-black / steel-indigo (4)
  n: '#273352', // deep midnight slate-blue
  i: '#43557d', // steel-indigo midtone
  I: '#728bb8', // pale slate-blue sheen (center-line highlight)
  j: '#b2c7e6', // crisp ice-blue specular

  // Forest Beetle — iridescent dark teal-bronze elytra (3)
  B: '#162d2a', // deep beetle-teal chitin
  E: '#2d6156', // metallic forest-teal elytra midtone
  T: '#66ad93', // bright metallic teal sheen along elytra

  // Alate Wings & Crisp White Glints (3)
  W: '#dce8f5cc', // translucent pale pearl-blue wing membrane
  V: '#8ca2bacc', // delicate translucent wing vein
  w: '#f7f9fc', // crisp white glint / egg highlight / wing leading edge

  // Brood, Fungus Comb & Seed (5)
  e: '#f2ead6', // warm ivory-cream (egg, larva, pupa, fungus comb)
  p: '#d9c196', // soft parchment tan (pupa folds, larva shading)
  P: '#ab8d5e', // warm ochre-tan (pupa/larva creases)
  y: '#e8c34a', // golden wheat-grain (seed base)
  Y: '#b08120', // toasted gold-brown (seed crease & rim)

  // Organic Items: Berry, Honeydew, Meat, Leaf, Cactus Fruit, Fungus (12)
  z: '#b52126', // deep ripe crimson (berry base)
  Z: '#ed4a45', // glossy bright red (berry highlight)
  H: '#d97614', // rich AMBER (honeydew base — distinctly orange-amber, not seed yellow)
  A: '#ffbc3b', // luminous golden-amber (honeydew inner glow)
  X: '#dea088', // pale beetle meat flesh
  x: '#a33330', // raw meat shadow
  '1': '#296b27', // deep leaf green (leaf edge / calyx / aphid dark)
  '2': '#55a336', // fresh leaf mid green (leaf blade / aphid body / garden fleck)
  '3': '#9cd95b', // bright yellow-green (leaf midrib / aphid sheen / mould)
  '4': '#c72a74', // ripe magenta prickly-pear (cactus fruit base)
  '5': '#f578b2', // bright magenta-pink highlight (cactus fruit)
  G: '#cce0a6', // fuzzy pale green-white mould (fungus)

  // Soil, Raised Light Crater Rim, Plug, Root, Rival Rim, Worm (9)
  D: '#694528', // woody bark / dark soil crumb / crater lip shade
  s: '#8f653e', // mid earth brown (dirt dark / shaded rim / root mid)
  S: '#bf905c', // warm sandy loam (dirt mid / crater slope)
  t: '#e2b982', // pale sunlit soil (LIGHT raised rim & soil plug)
  l: '#f5d9aa', // bright dry sand-clay highlight (top rim crest & plug dome)
  '6': '#babab4', // light cool pebble-grey (rival entrance lit rim)
  '7': '#d47f78', // pink-brown earthworm base
  '8': '#a1504d', // earthworm ring groove / shadow
  '9': '#f0beb2'  // pale earthworm saddle band (clitellum)
};

const BIOMES = {
  forest: {
    moss: [[90, 112, 50], [60, 130, 44]],
    litter: [[104, 78, 52], [128, 92, 56]],
    rock: [96, 94, 90],
    mound: [164, 124, 82],
    grass: [76, 114, 46],
    strata: [null, [94, 66, 45], [126, 92, 60], [152, 96, 64], [190, 160, 112]],
    tunnel: [56, 38, 25],
    chamber: [70, 47, 32],
    water: [64, 118, 176],
    plug: [176, 136, 92]
  },
  desert: {
    moss: [[154, 146, 84], [128, 134, 72]],
    litter: [[204, 164, 110], [222, 182, 124]],
    rock: [154, 122, 96],
    mound: [206, 164, 110],
    grass: [136, 140, 74],
    strata: [null, [194, 150, 96], [174, 112, 70], [146, 78, 54], [216, 184, 132]],
    tunnel: [76, 46, 30],
    chamber: [94, 58, 38],
    water: [58, 128, 168],
    plug: [216, 174, 120]
  },
  jungle: {
    moss: [[40, 112, 54], [28, 88, 46]],
    litter: [[68, 52, 36], [84, 62, 42]],
    rock: [82, 88, 82],
    mound: [122, 88, 56],
    grass: [44, 118, 56],
    strata: [null, [66, 48, 32], [92, 66, 43], [120, 76, 50], [146, 116, 80]],
    tunnel: [46, 32, 22],
    chamber: [60, 42, 29],
    water: [48, 114, 156],
    plug: [134, 98, 64]
  }
};

// Warm field-naturalist terrarium sound palette:
// Exclusively filtered noise, triangle, and sine with gentle lowpass filters.
// Distinct pitch registers: lay (~500 Hz), milk (~1000 Hz), hatch (~1400-2000 Hz 2-note chirp).
const SOUNDS = {
  dig: {
    wave: 'noise', freq: 1050, freqEnd: 580, q: 1.6, dur: 0.055, vol: 0.10, attack: 0.008, lowpass: 2200
  },
  pick: [
    { wave: 'noise', freq: 2200, freqEnd: 1300, q: 3.2, dur: 0.022, vol: 0.055, attack: 0.002, lowpass: 3200 },
    { wave: 'triangle', freq: 1250, freqEnd: 820, dur: 0.02, vol: 0.04, attack: 0.002, lowpass: 2400 }
  ],
  drop: {
    wave: 'noise', freq: 680, freqEnd: 340, q: 1.2, dur: 0.058, vol: 0.095, attack: 0.006, lowpass: 1500
  },
  store: [
    { wave: 'triangle', freq: 280, freqEnd: 155, dur: 0.065, vol: 0.095, attack: 0.004, lowpass: 880 },
    { wave: 'noise', freq: 620, freqEnd: 380, q: 2.0, dur: 0.032, vol: 0.045, attack: 0.003, lowpass: 950 }
  ],
  enter: {
    wave: 'triangle', freq: 560, freqEnd: 380, dur: 0.028, vol: 0.04, attack: 0.003, lowpass: 1400
  },
  exit: {
    wave: 'triangle', freq: 410, freqEnd: 590, dur: 0.028, vol: 0.04, attack: 0.003, lowpass: 1400
  },
  eat: {
    wave: 'noise', freq: 1450, freqEnd: 950, q: 2.5, dur: 0.032, vol: 0.065, attack: 0.004, lowpass: 2600, repeat: 2, gap: 0.022
  },
  lay: {
    wave: 'sine', freq: 440, freqEnd: 560, dur: 0.085, vol: 0.11, attack: 0.012, lowpass: 1200
  },
  hatch: [
    { wave: 'sine', freq: 1380, freqEnd: 1620, dur: 0.055, vol: 0.095, attack: 0.006, lowpass: 3000 },
    { wave: 'triangle', freq: 1680, freqEnd: 2020, dur: 0.075, vol: 0.085, attack: 0.008, delay: 0.065, lowpass: 3200 }
  ],
  death: [
    { wave: 'sine', freq: 150, freqEnd: 68, dur: 0.15, vol: 0.14, attack: 0.008, lowpass: 420 },
    { wave: 'noise', freq: 480, freqEnd: 240, q: 1.2, dur: 0.09, vol: 0.07, attack: 0.01, delay: 0.015, lowpass: 900 }
  ],
  alarm: [
    { wave: 'noise', freq: 2900, freqEnd: 2100, q: 5.5, dur: 0.045, vol: 0.20, attack: 0.003, lowpass: 4400, repeat: 3, gap: 0.025 },
    { wave: 'triangle', freq: 1150, freqEnd: 1480, dur: 0.05, vol: 0.085, attack: 0.004, delay: 0.015, lowpass: 2200, repeat: 2, gap: 0.045 }
  ],
  plug: [
    { wave: 'triangle', freq: 125, freqEnd: 58, dur: 0.22, vol: 0.24, attack: 0.01, lowpass: 360 },
    { wave: 'noise', freq: 420, freqEnd: 210, q: 1.0, dur: 0.16, vol: 0.14, attack: 0.015, delay: 0.02, lowpass: 900 }
  ],
  unplug: [
    { wave: 'noise', freq: 760, freqEnd: 1180, q: 1.3, dur: 0.11, vol: 0.14, attack: 0.015, lowpass: 2000, repeat: 2, gap: 0.035 },
    { wave: 'triangle', freq: 180, freqEnd: 240, dur: 0.10, vol: 0.07, attack: 0.015, lowpass: 600 }
  ],
  rain: [
    { wave: 'noise', freq: 1450, freqEnd: 1100, q: 0.65, dur: 1.48, vol: 0.18, attack: 0.18, lowpass: 3000 },
    { wave: 'noise', freq: 3400, freqEnd: 2400, q: 4.5, dur: 0.035, vol: 0.065, attack: 0.003, lowpass: 4500, repeat: 8, gap: 0.14, delay: 0.10 }
  ],
  place: [
    { wave: 'triangle', freq: 420, freqEnd: 240, dur: 0.045, vol: 0.10, attack: 0.003, lowpass: 1300 },
    { wave: 'noise', freq: 950, q: 1.5, dur: 0.025, vol: 0.045, attack: 0.002, lowpass: 1800 }
  ],
  flip: [
    { wave: 'noise', freq: 650, freqEnd: 1850, q: 1.3, dur: 0.23, vol: 0.16, attack: 0.045, lowpass: 2800 },
    { wave: 'sine', freq: 260, freqEnd: 390, dur: 0.18, vol: 0.06, attack: 0.03, delay: 0.03, lowpass: 800 }
  ],
  skirmish: [
    { wave: 'noise', freq: 2400, freqEnd: 1350, q: 3.5, dur: 0.032, vol: 0.11, attack: 0.002, lowpass: 3600, repeat: 2, gap: 0.018 },
    { wave: 'triangle', freq: 920, freqEnd: 520, dur: 0.028, vol: 0.065, attack: 0.002, delay: 0.015, lowpass: 1600 }
  ],
  speed: {
    wave: 'triangle', freq: 620, freqEnd: 820, dur: 0.032, vol: 0.08, attack: 0.003, lowpass: 1800
  },
  carve: [
    { wave: 'noise', freq: 820, freqEnd: 460, q: 1.3, dur: 0.082, vol: 0.14, attack: 0.008, lowpass: 1700 },
    { wave: 'triangle', freq: 190, freqEnd: 120, dur: 0.06, vol: 0.06, attack: 0.005, lowpass: 500 }
  ],
  cavein: [
    { wave: 'triangle', freq: 115, freqEnd: 46, dur: 0.25, vol: 0.24, attack: 0.008, lowpass: 360 },
    { wave: 'noise', freq: 440, freqEnd: 170, q: 0.95, dur: 0.23, vol: 0.17, attack: 0.012, delay: 0.02, lowpass: 1100 }
  ],
  heat: [
    { wave: 'sine', freq: 340, freqEnd: 480, dur: 0.16, vol: 0.12, attack: 0.03, lowpass: 1000 },
    { wave: 'triangle', freq: 510, freqEnd: 640, dur: 0.12, vol: 0.045, attack: 0.03, delay: 0.02, lowpass: 1100 }
  ],
  milk: {
    wave: 'sine', freq: 950, freqEnd: 1140, dur: 0.042, vol: 0.075, attack: 0.006, lowpass: 2200
  },
  beetle: [
    { wave: 'triangle', freq: 165, freqEnd: 105, dur: 0.12, vol: 0.13, attack: 0.008, lowpass: 480 },
    { wave: 'noise', freq: 980, freqEnd: 620, q: 2.8, dur: 0.048, vol: 0.095, attack: 0.005, lowpass: 1600, repeat: 2, gap: 0.024 }
  ],
  flight: [
    { wave: 'sine', freq: 480, freqEnd: 920, dur: 0.32, vol: 0.14, attack: 0.045, lowpass: 1800 },
    { wave: 'noise', freq: 1900, freqEnd: 3100, q: 2.4, dur: 0.065, vol: 0.085, attack: 0.01, lowpass: 3600, repeat: 4, gap: 0.03, delay: 0.03 }
  ],
  snip: [
    { wave: 'noise', freq: 2700, freqEnd: 1550, q: 3.8, dur: 0.036, vol: 0.095, attack: 0.002, lowpass: 4200 },
    { wave: 'triangle', freq: 1480, freqEnd: 900, dur: 0.022, vol: 0.045, attack: 0.002, lowpass: 2400 }
  ],
  raid: [
    { wave: 'triangle', freq: 260, freqEnd: 410, dur: 0.38, vol: 0.16, attack: 0.04, lowpass: 780 },
    { wave: 'noise', freq: 2100, freqEnd: 2600, q: 3.8, dur: 0.055, vol: 0.13, attack: 0.005, lowpass: 3400, repeat: 4, gap: 0.048, delay: 0.02 }
  ],
  worm: [
    { wave: 'noise', freq: 720, freqEnd: 320, q: 2.4, dur: 0.13, vol: 0.11, attack: 0.02, lowpass: 1350 },
    { wave: 'sine', freq: 310, freqEnd: 145, dur: 0.11, vol: 0.095, attack: 0.015, delay: 0.01, lowpass: 650 }
  ],
  collapse: [
    { wave: 'triangle', freq: 92, freqEnd: 42, dur: 0.38, vol: 0.26, attack: 0.018, lowpass: 320 },
    { wave: 'noise', freq: 390, freqEnd: 140, q: 0.85, dur: 0.36, vol: 0.18, attack: 0.025, delay: 0.035, lowpass: 1050 }
  ]
};

module.exports = { PALETTE, BIOMES, SOUNDS };
