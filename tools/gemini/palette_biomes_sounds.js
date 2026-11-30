// Palette (64 / 64 colors), Biome terrain colors, 38 warm field-naturalist sound recipes,
// and 6 layered ambience beds for Ant Colony Simulation asset pack v7 (format: "antsim-assets/3", res: 2).

const PALETTE = {
  // Outlines & Neutrals (6)
  k: '#170c06', // deep walnut-black crisp outline
  K: '#26140f', // dark soot-brown (fire ant dark gaster, crater inner shaft)
  '0': '#060302', // pitch burrow pit / spider eyes
  N: '#171d2b', // cool charcoal-navy (rival outline / rival shaft wall)
  o: '#565452', // cool slate-grey dark (rival rim shade / refuse)
  O: '#8d8c88', // cool slate-grey mid (rival rim / refuse fleck)

  // Wolf Spider & Silk Web — naturalistic smoky taupe fur + translucent silver silk (5)
  g: '#3d3733', // deep smoky charcoal-taupe spider fur shadow
  Q: '#75685c', // naturalistic wolf-spider taupe-brown fur midtone
  J: '#aba092', // pale dorsal stripe & spider leg band highlight
  '~': '#e6eef799', // translucent silver spider-web main silk strand
  '_': '#c8d4e055', // faint gossamer spider-web secondary strand

  // Harvester Worker & Queen — warm espresso to glossy honey sheen (5)
  d: '#381e10', // dark espresso chitin
  b: '#6e3b1c', // rich warm chestnut base
  a: '#9c582b', // warm caramel-amber sheen (center-line highlight, pops underground)
  h: '#d49452', // glossy honey-ochre specular glint
  q: '#4d1b0f', // deep royal mahogany (queen gaster bands)

  // Callow — warm pale translucent-looking amber (2; shares 'h' golden-amber base)
  c: '#ad6d2a', // soft amber-brown edge
  L: '#f7d486', // pale luminous amber highlight

  // Terrain Prop Soft Contact Shadow (1 — matches engine's rgba(10,6,2,0.32) ant drop shadow)
  ':': '#0a060252', // translucent contact shadow adapting naturally to moss, sand, and dark humus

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
  ],

  // --- v1.3 / v4 New Sound Events ---
  // fightStart: short, quieter chitter when a fight begins (vol <= 0.12)
  fightStart: [
    { wave: 'noise', freq: 2600, freqEnd: 1850, q: 4.8, dur: 0.036, vol: 0.105, attack: 0.003, lowpass: 3800, repeat: 2, gap: 0.022 },
    { wave: 'triangle', freq: 980, freqEnd: 1220, dur: 0.042, vol: 0.06, attack: 0.004, delay: 0.012, lowpass: 1900 }
  ],
  // victory: warm rising two-note flourish when a predator or rival colony is defeated
  victory: [
    { wave: 'triangle', freq: 523, freqEnd: 532, dur: 0.14, vol: 0.13, attack: 0.008, lowpass: 1600 },
    { wave: 'sine', freq: 784, freqEnd: 792, dur: 0.24, vol: 0.13, attack: 0.01, delay: 0.11, lowpass: 2200 },
    { wave: 'triangle', freq: 1175, freqEnd: 1160, dur: 0.18, vol: 0.045, attack: 0.012, delay: 0.12, lowpass: 2000 }
  ],
  // spider: dry, creeping lowpass rasp when a spider appears or lunges
  spider: [
    { wave: 'noise', freq: 680, freqEnd: 420, q: 2.6, dur: 0.07, vol: 0.13, attack: 0.008, lowpass: 850, repeat: 3, gap: 0.028 },
    { wave: 'triangle', freq: 125, freqEnd: 82, dur: 0.22, vol: 0.11, attack: 0.015, delay: 0.01, lowpass: 340 }
  ],
  // antlion: granular sand slide ending in a crisp chitinous jaw snap
  antlion: [
    { wave: 'noise', freq: 1750, freqEnd: 620, q: 1.5, dur: 0.20, vol: 0.11, attack: 0.025, lowpass: 2600 },
    { wave: 'noise', freq: 2400, freqEnd: 950, q: 3.4, dur: 0.032, vol: 0.15, attack: 0.002, delay: 0.165, lowpass: 3200 },
    { wave: 'triangle', freq: 480, freqEnd: 165, dur: 0.038, vol: 0.13, attack: 0.002, delay: 0.165, lowpass: 1100 }
  ],
  // milestone: gentle rewarding chime when a colony goal is reached (vol <= 0.15)
  milestone: [
    { wave: 'sine', freq: 698, dur: 0.26, vol: 0.11, attack: 0.014, lowpass: 2400 },
    { wave: 'sine', freq: 1046, dur: 0.34, vol: 0.10, attack: 0.016, delay: 0.09, lowpass: 2800 },
    { wave: 'triangle', freq: 1397, dur: 0.22, vol: 0.035, attack: 0.02, delay: 0.11, lowpass: 2200 }
  ],
  // warning: soft but noticeable warm descending two-tone for outbreak, flood, starvation (vol <= 0.15)
  warning: [
    { wave: 'triangle', freq: 340, freqEnd: 332, dur: 0.14, vol: 0.13, attack: 0.012, lowpass: 950 },
    { wave: 'triangle', freq: 255, freqEnd: 245, dur: 0.20, vol: 0.13, attack: 0.014, delay: 0.15, lowpass: 850 },
    { wave: 'sine', freq: 170, freqEnd: 164, dur: 0.18, vol: 0.06, attack: 0.015, delay: 0.15, lowpass: 500 }
  ],

  // --- v1.7 / v7 New Sound Events ---
  // beacon: crisp wooden pin tap + warm rising two-note call (vol <= 0.12, under 0.28 s)
  beacon: [
    { wave: 'noise', freq: 1650, freqEnd: 820, q: 3.2, dur: 0.026, vol: 0.085, attack: 0.002, lowpass: 2600 },
    { wave: 'triangle', freq: 460, freqEnd: 260, dur: 0.034, vol: 0.075, attack: 0.002, lowpass: 1200 },
    { wave: 'triangle', freq: 587, freqEnd: 600, dur: 0.095, vol: 0.105, attack: 0.008, delay: 0.028, lowpass: 1800 },
    { wave: 'sine', freq: 880, freqEnd: 896, dur: 0.135, vol: 0.11, attack: 0.010, delay: 0.115, lowpass: 2400 }
  ],
  // replete: soft resonant liquid nectar-drop swell (vol <= 0.10, around 680 -> 920 Hz sine/triangle, under 0.14 s)
  replete: [
    { wave: 'sine', freq: 680, freqEnd: 920, dur: 0.115, vol: 0.09, attack: 0.014, lowpass: 2000 },
    { wave: 'triangle', freq: 1360, freqEnd: 1840, dur: 0.085, vol: 0.035, attack: 0.012, delay: 0.018, lowpass: 2400 }
  ],
  // sprout: tiny crisp botanical pop/rustle (vol <= 0.09, under 0.10 s)
  sprout: [
    { wave: 'sine', freq: 520, freqEnd: 790, dur: 0.038, vol: 0.075, attack: 0.003, lowpass: 1800 },
    { wave: 'noise', freq: 2350, freqEnd: 1550, q: 2.8, dur: 0.052, vol: 0.065, attack: 0.005, delay: 0.026, lowpass: 3400 }
  ],
  // chime: soft wooden/glass tap for chamber role/lock (vol <= 0.10, under 0.12 s)
  chime: [
    { wave: 'sine', freq: 830, freqEnd: 812, dur: 0.092, vol: 0.088, attack: 0.003, lowpass: 2400 },
    { wave: 'triangle', freq: 1660, freqEnd: 1240, dur: 0.032, vol: 0.045, attack: 0.002, lowpass: 2800 }
  ]
};

// v1.3 Ambience Beds: 1-4 quiet looping layers (vol <= 0.2, slow organic LFO swells, total quiet)
// + 0-6 occasional panned one-shot chirps. Nothing harsh, nothing that loops audibly every second.
const AMBIENCE = {
  forest: {
    layers: [
      { wave: 'noise', freq: 720, q: 0.75, vol: 0.065, lowpass: 1850, lfo: { rate: 0.09, depth: 0.55 } },
      { wave: 'noise', freq: 2250, q: 1.3, vol: 0.028, lowpass: 3400, lfo: { rate: 0.14, depth: 0.65 } },
      { wave: 'noise', freq: 240, q: 0.9, vol: 0.032, lowpass: 600, lfo: { rate: 0.05, depth: 0.35 } }
    ],
    chirps: [
      {
        recipe: [
          { wave: 'sine', freq: 2450, freqEnd: 2850, dur: 0.09, vol: 0.042, attack: 0.015, lowpass: 3800 },
          { wave: 'sine', freq: 2750, freqEnd: 2200, dur: 0.13, vol: 0.036, attack: 0.018, delay: 0.11, lowpass: 3600 }
        ],
        every: [9, 22],
        pan: true
      },
      {
        recipe: { wave: 'sine', freq: 3100, freqEnd: 2700, dur: 0.05, vol: 0.03, attack: 0.008, lowpass: 4200, repeat: 3, gap: 0.055 },
        every: [14, 30],
        pan: true
      },
      {
        recipe: { wave: 'noise', freq: 1800, freqEnd: 1100, q: 2.2, dur: 0.11, vol: 0.038, attack: 0.02, lowpass: 2800 },
        every: [6, 15],
        pan: true
      }
    ]
  },

  desert: {
    layers: [
      { wave: 'noise', freq: 1150, q: 1.8, vol: 0.062, lowpass: 2600, lfo: { rate: 0.08, depth: 0.65 } },
      { wave: 'noise', freq: 3400, q: 1.6, vol: 0.024, lowpass: 4800, lfo: { rate: 0.13, depth: 0.7 } },
      { wave: 'sine', freq: 168, vol: 0.018, lowpass: 420, lfo: { rate: 0.04, depth: 0.5 } }
    ],
    chirps: [
      {
        recipe: [
          { wave: 'noise', freq: 4600, freqEnd: 4200, q: 7.5, dur: 0.65, vol: 0.036, attack: 0.18, lowpass: 5400, repeat: 2, gap: 0.12 },
          { wave: 'triangle', freq: 3900, freqEnd: 3600, dur: 0.58, vol: 0.016, attack: 0.16, delay: 0.04, lowpass: 4600 }
        ],
        every: [11, 26],
        pan: true
      },
      {
        recipe: { wave: 'noise', freq: 2800, freqEnd: 1600, q: 2.0, dur: 0.24, vol: 0.035, attack: 0.05, lowpass: 3800 },
        every: [6, 14],
        pan: true
      },
      {
        recipe: { wave: 'sine', freq: 1950, freqEnd: 1580, dur: 0.32, vol: 0.028, attack: 0.06, lowpass: 2800 },
        every: [18, 38],
        pan: true
      }
    ]
  },

  jungle: {
    layers: [
      { wave: 'noise', freq: 950, q: 0.65, vol: 0.068, lowpass: 2200, lfo: { rate: 0.07, depth: 0.4 } },
      { wave: 'noise', freq: 3800, q: 3.6, vol: 0.03, lowpass: 5200, lfo: { rate: 0.16, depth: 0.55 } },
      { wave: 'noise', freq: 310, q: 0.95, vol: 0.034, lowpass: 720, lfo: { rate: 0.05, depth: 0.3 } }
    ],
    chirps: [
      {
        recipe: [
          { wave: 'triangle', freq: 420, freqEnd: 640, dur: 0.095, vol: 0.045, attack: 0.012, lowpass: 1200, repeat: 2, gap: 0.09 },
          { wave: 'sine', freq: 440, freqEnd: 680, dur: 0.085, vol: 0.032, attack: 0.012, delay: 0.01, lowpass: 1300, repeat: 2, gap: 0.09 }
        ],
        every: [6, 16],
        pan: true
      },
      {
        recipe: { wave: 'noise', freq: 4400, freqEnd: 3900, q: 6.5, dur: 0.055, vol: 0.038, attack: 0.008, lowpass: 5500, repeat: 3, gap: 0.045 },
        every: [4.5, 11],
        pan: true
      },
      {
        recipe: { wave: 'sine', freq: 1250, freqEnd: 1850, dur: 0.045, vol: 0.038, attack: 0.004, lowpass: 2800 },
        every: [5, 13],
        pan: true
      },
      {
        recipe: [
          { wave: 'sine', freq: 1650, freqEnd: 2280, dur: 0.12, vol: 0.036, attack: 0.02, lowpass: 3200 },
          { wave: 'sine', freq: 2180, freqEnd: 1480, dur: 0.16, vol: 0.032, attack: 0.025, delay: 0.15, lowpass: 3000 }
        ],
        every: [13, 28],
        pan: true
      }
    ]
  },

  underground: {
    layers: [
      { wave: 'noise', freq: 135, q: 1.1, vol: 0.088, lowpass: 310, lfo: { rate: 0.06, depth: 0.35 } },
      { wave: 'sine', freq: 86, vol: 0.025, lowpass: 220, lfo: { rate: 0.04, depth: 0.4 } }
    ],
    chirps: [
      {
        recipe: { wave: 'noise', freq: 1350, freqEnd: 680, q: 1.8, dur: 0.085, vol: 0.042, attack: 0.014, lowpass: 2100, repeat: 3, gap: 0.035 },
        every: [6, 15],
        pan: true
      },
      {
        recipe: { wave: 'sine', freq: 1120, freqEnd: 1640, dur: 0.05, vol: 0.045, attack: 0.004, lowpass: 2400 },
        every: [8, 19],
        pan: true
      },
      {
        recipe: { wave: 'noise', freq: 420, freqEnd: 210, q: 1.4, dur: 0.14, vol: 0.035, attack: 0.025, lowpass: 850 },
        every: [12, 26],
        pan: true
      }
    ]
  },

  rain: {
    layers: [
      { wave: 'noise', freq: 1550, q: 0.55, vol: 0.095, lowpass: 3200, lfo: { rate: 0.11, depth: 0.3 } },
      { wave: 'noise', freq: 3600, q: 0.9, vol: 0.042, lowpass: 5200, lfo: { rate: 0.17, depth: 0.4 } },
      { wave: 'noise', freq: 460, q: 0.8, vol: 0.038, lowpass: 950, lfo: { rate: 0.07, depth: 0.25 } }
    ],
    chirps: [
      {
        recipe: { wave: 'noise', freq: 2600, freqEnd: 1400, q: 3.2, dur: 0.032, vol: 0.048, attack: 0.003, lowpass: 3800, repeat: 2, gap: 0.07 },
        every: [0.9, 2.6],
        pan: true
      },
      {
        recipe: { wave: 'sine', freq: 1350, freqEnd: 1920, dur: 0.038, vol: 0.038, attack: 0.003, lowpass: 2900 },
        every: [1.8, 4.8],
        pan: true
      },
      {
        recipe: { wave: 'triangle', freq: 740, freqEnd: 1080, dur: 0.048, vol: 0.036, attack: 0.004, lowpass: 1800 },
        every: [3.0, 7.5],
        pan: true
      }
    ]
  },

  night: {
    layers: [
      { wave: 'noise', freq: 540, q: 0.9, vol: 0.04, lowpass: 1300, lfo: { rate: 0.06, depth: 0.4 } },
      { wave: 'noise', freq: 4150, q: 6.0, vol: 0.022, lowpass: 5400, lfo: { rate: 0.12, depth: 0.55 } }
    ],
    chirps: [
      {
        recipe: { wave: 'sine', freq: 4250, freqEnd: 4180, dur: 0.034, vol: 0.038, attack: 0.004, lowpass: 5200, repeat: 4, gap: 0.032 },
        every: [2.8, 6.8],
        pan: true
      },
      {
        recipe: { wave: 'triangle', freq: 3650, freqEnd: 3580, dur: 0.038, vol: 0.034, attack: 0.005, lowpass: 4500, repeat: 3, gap: 0.038 },
        every: [4.2, 9.5],
        pan: true
      },
      {
        recipe: [
          { wave: 'sine', freq: 460, freqEnd: 430, dur: 0.24, vol: 0.032, attack: 0.05, lowpass: 900 },
          { wave: 'sine', freq: 430, freqEnd: 395, dur: 0.28, vol: 0.028, attack: 0.05, delay: 0.29, lowpass: 860 }
        ],
        every: [18, 40],
        pan: true
      }
    ]
  }
};

module.exports = { PALETTE, BIOMES, SOUNDS, AMBIENCE };
