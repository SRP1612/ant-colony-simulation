// Hand-crafted res-2 item, entrance, surface hazard, and v1.7 colony/world sprites (25 sprites total).
// Every item has a unique silhouette.

// Build 4-frame 18x18 antlion sand-pit cone:
// Concave funnel lit on bottom-right inner wall and shaded on top-left inner wall (inverse of raised mound),
// with sand grains trickling inward across 4 frames toward the curved jaws waiting at the pit bottom.
function buildAntlionPitFrames() {
  const frames = [];
  const cx = 8.5, cy = 8.5;
  // Trickle streaks moving radially inward from rim toward apex across the 4 frames
  const streaks = [
    { ang: -2.35, phase: 0 }, // upper-left slope
    { ang: -0.75, phase: 1 }, // upper-right slope
    { ang: 0.65, phase: 2 },  // lower-right sunlit slope
    { ang: 2.15, phase: 3 },  // lower-left slope
    { ang: 1.45, phase: 1 },  // bottom slope
    { ang: -1.55, phase: 2 }  // top slope
  ];
  for (let f = 0; f < 4; f++) {
    const g = Array.from({ length: 18 }, () => Array(18).fill('.'));
    for (let y = 0; y < 18; y++) {
      for (let x = 0; x < 18; x++) {
        const dx = x - cx, dy = y - cy;
        const r = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        // Slightly organic scalloped sandy pit rim (unique silhouette vs circular entrance)
        const rimR = 8.4 + Math.sin(ang * 3 + 0.4) * 0.35 + Math.cos(ang * 5) * 0.2;
        if (r > rimR) continue;
        // Concave lighting dot product: top-left inner slope is in shadow, bottom-right inner slope catches sun
        const light = (dx + dy) / (r * Math.SQRT2 || 1); // -1 at top-left, +1 at bottom-right
        if (r >= rimR - 1.05) {
          // Outer lip crest where pit meets ground
          g[y][x] = light < -0.15 ? 't' : light > 0.35 ? 's' : 'S';
        } else if (r >= 5.5) {
          // Upper funnel wall (steep sandy slope)
          if (light < -0.35) g[y][x] = 'D';
          else if (light < 0.05) g[y][x] = 's';
          else if (light < 0.45) g[y][x] = 'S';
          else if (light < 0.78) g[y][x] = 't';
          else g[y][x] = 'l';
        } else if (r >= 3.2) {
          // Mid funnel wall (deeper shade with subtle stepped concentric ripple)
          if (light < -0.25) g[y][x] = 'K';
          else if (light < 0.15) g[y][x] = 'D';
          else if (light < 0.52) g[y][x] = 's';
          else g[y][x] = 'S';
        } else if (r >= 1.8) {
          // Deep funnel throat right above the jaws
          g[y][x] = light > 0.35 ? 'D' : 'K';
        } else {
          // Pitch-dark pit bottom where the antlion waits
          g[y][x] = '0';
        }
      }
    }
    // Animated cascading sand grains trickling inward down the funnel slopes
    for (const st of streaks) {
      const step = (f + st.phase) % 4;
      const rLead = 7.4 - step * 1.45;
      const rTrail = rLead + 1.1;
      for (const [rad, bright] of [[rLead, true], [rTrail, false]]) {
        const px = Math.round(cx + Math.cos(st.ang) * rad);
        const py = Math.round(cy + Math.sin(st.ang) * rad);
        if (px >= 1 && px < 17 && py >= 1 && py < 17 && g[py][px] !== '.') {
          const light = ((px - cx) + (py - cy)) / (rad * Math.SQRT2 || 1);
          g[py][px] = bright ? (light > 0 ? 'l' : 't') : (light > 0 ? 't' : 'S');
        }
      }
    }
    // Two curved sickle antlion jaws peeking out from the bottom apex (subtle shift on frame 3)
    const jawSpread = f === 3 ? 1 : 0;
    const jaws = [
      // Left curved pincer jaw
      [7, 10, 'd'], [6, 9, 'k'], [7, 8 - jawSpread, 'b'], [8, 7 - jawSpread, 'h'],
      // Right curved pincer jaw
      [10, 10, 'd'], [11, 9, 'k'], [10, 8 - jawSpread, 'b'], [9, 7 - jawSpread, 'h']
    ];
    for (const [jx, jy, ch] of jaws) g[jy][jx] = ch;
    frames.push(g.map(r => r.join('')));
  }
  return frames;
}

const ITEM_SPRITES = {
  // 6x6 oval wheat grain with a visible dark longitudinal seam
  seed: {
    w: 6, h: 6,
    frames: [[
      '...YY.',
      '..ywYY',
      '.yyYyy',
      '.yYyyY',
      'YYyyY.',
      '.YYY..'
    ]]
  },

  // 6x6 round glossy red berry with pale highlight and tiny green calyx
  berry: {
    w: 6, h: 6,
    frames: [[
      '..12..',
      '.zZZz.',
      'zZwZZz',
      'zZZZZz',
      '.zzzz.',
      '..zz..'
    ]]
  },

  // 6x6 asymmetric lumpy soil crumb in warm earth browns
  dirt: {
    w: 6, h: 6,
    frames: [[
      '.St...',
      'SStSS.',
      'DsSSsD',
      'DsssSD',
      '.DssSD',
      '..DDD.'
    ]]
  },

  // 6x6 small smooth pearly oval egg (delicate, smaller than seed/pupa)
  egg: {
    w: 6, h: 6,
    frames: [[
      '......',
      '..we..',
      '.weee.',
      '.eeep.',
      '..ep..',
      '......'
    ]]
  },

  // 6x6 curved C-shaped grub with segment lines; 2-frame subtle wriggle
  larva: {
    w: 6, h: 6,
    frames: [
      [
        '..ee..',
        '.ewPe.',
        '.eP...',
        '.eeP..',
        '.pPpe.',
        '..pp..'
      ],
      [
        '..eep.',
        '.ewP..',
        '.eeP..',
        '.pP...',
        '..ePpe',
        '...pp.'
      ]
    ]
  },

  // 6x8 pale cream elongated cocoon with folded-limb hint of an ant
  pupa: {
    w: 6, h: 8,
    frames: [[
      '..pp..',
      '.ewee.',
      '.ePee.',
      '.epPe.',
      '.ePpe.',
      '.epPe.',
      '.ppPp.',
      '..PP..'
    ]]
  },

  // 8x6 dead ant on its back with curled-up legs sticking upward
  corpse: {
    w: 8, h: 6,
    frames: [[
      '.k.k..k.',
      'k..k.k.k',
      '.d.k.k..',
      'kd.dd.dk',
      'kbaabdbk',
      '.kkkkkk.'
    ]]
  },

  // 6x6 scattered irregular grey-brown refuse flecks
  waste: {
    w: 6, h: 6,
    frames: [[
      '.Oo...',
      '.oD.s.',
      '...Ds.',
      '.s....',
      '.oO.oD',
      '..o.D.'
    ]]
  },

  // 6x6 fuzzy pale green-white mould tuft with wispy edges
  fungus: {
    w: 6, h: 6,
    frames: [[
      '..w.G.',
      '.G3G2.',
      'w3wG3G',
      '.G23w.',
      '..G2G.',
      '.G..2.'
    ]]
  },

  // 8x6 pear-shaped green aphid with legs and two little rear cornicle tubes (2 frames)
  aphid: {
    w: 8, h: 6,
    frames: [
      [
        '1.1.....',
        '.12321..',
        '12w33212',
        '1222221.',
        '.11211..',
        '.1.1.1..'
      ],
      [
        '1.1.....',
        '.12321.2',
        '12w3321.',
        '1222221.',
        '.11211..',
        '1..1..1.'
      ]
    ]
  },

  // 6x6 translucent AMBER teardrop droplet with shifting white glint (2 frames)
  honeydew: {
    w: 6, h: 6,
    frames: [
      [
        '..H...',
        '.HAA..',
        '.HwAH.',
        'HAAAH.',
        'HAAHH.',
        '.HHH..'
      ],
      [
        '..H...',
        '.HAA..',
        '.HAAH.',
        'HAwAH.',
        'HAAHH.',
        '.HHH..'
      ]
    ]
  },

  // 8x8 chunk of beetle: iridescent dark shell piece wrapping pale pinkish flesh
  meat: {
    w: 8, h: 8,
    frames: [[
      '..kkkk..',
      '.kBEETk.',
      'kBETxXXk',
      'kBExXexk',
      'kBExXXxk',
      '.kBxxxk.',
      '..kXxx..',
      '...kk...'
    ]]
  },

  // 8x6 jagged leaf fragment with midrib vein and tiny petiole stem
  leaf: {
    w: 8, h: 6,
    frames: [[
      '....121.',
      '..122321',
      '.123321.',
      '1232221.',
      '11221...',
      '1.......'
    ]]
  },

  // 8x8 spongy cream-white fungus comb with green leaf flecks (2 frames shimmer)
  fungus_garden: {
    w: 8, h: 8,
    frames: [
      [
        '..ee.ee.',
        '.ewp2ewe',
        'epPeepeP',
        'e2ePwe2e',
        'eppeP3pe',
        '.e3pPpe.',
        '.pp2epp.',
        '..p..p..'
      ],
      [
        '..ee.ee.',
        '.eep2eee',
        'epPwepeP',
        'e2ePee2e',
        'eppeP3we',
        '.e3pPpe.',
        '.pp2epp.',
        '..p..p..'
      ]
    ]
  },

  // 8x8 ripe magenta prickly-pear cactus fruit with dimpled crown and pale spine dots
  cactus_fruit: {
    w: 8, h: 8,
    frames: [[
      '..4..4..',
      '.454454.',
      '45w4e454',
      '45444444',
      '4e454e44',
      '44444454',
      '.44e444.',
      '..4444..'
    ]]
  },

  // 6x6 woody root segment whose ends meet the middle of each side to chain smoothly
  root: {
    w: 6, h: 6,
    frames: [[
      '..Ds..',
      '..sS..',
      'DsSDs.',
      '..sSDs',
      '..Ds..',
      '..sD..'
    ]]
  },

  // 18x18 player nest entrance crater: raised LIGHT soil rim (lit top-left, shaded bottom-right)
  // around a visible inner shaft wall and crisp dark burrow hole
  entrance: {
    w: 18, h: 18,
    frames: [[
      '.....SSllttSS.....',
      '...SStllllttSSS...',
      '..StllttttttSSsS..',
      '.StlttSSSSSSStssS.',
      '.SltSSDDDDKKDttss.',
      'StltSDKK0000KKStsD',
      'SlttDK0000000KStsD',
      'SttSD000000000KtsD',
      'SttSD000000000KtsD',
      'SttSDK00000000StsD',
      'SStSDK0000000DStsD',
      '.StSSDDK0000DSSts.',
      '.SstSSSSDDDDSSsts.',
      '..SsttSSSSSSSSss..',
      '..SsstttSSSSsssD..',
      '...DssstttssssD...',
      '....DDssssssDD....',
      '......DDDDDD......'
    ]]
  },

  // 18x18 plugged entrance: exact same crater rim, but hole is completely filled by a
  // bright, rounded, light-soil dome plug — clearly reads as CLOSED
  entrance_plugged: {
    w: 18, h: 18,
    frames: [[
      '.....SSllttSS.....',
      '...SStllllttSSS...',
      '..StllttttttSSsS..',
      '.StlttSSSSSSStssS.',
      '.SltSSssSSssSttss.',
      'StltSsStlllttSStsD',
      'SlttSStlllltttStsD',
      'SttSStlltttlltttsD',
      'SttSStltttttStttsD',
      'SttSStttttttStStsD',
      'SStSSSttttSSSSttsD',
      '.StSSssSSSSssSSts.',
      '.SstSSSSssssSSsts.',
      '..SsttSSSSSSSSss..',
      '..SsstttSSSSsssD..',
      '...DssstttssssD...',
      '....DDssssssDD....',
      '......DDDDDD......'
    ]]
  },

  // 18x18 rival entrance: cooler, greyer, lighter stone-ash crater rim (v1.4 derived from entrance)
  rival_entrance: {
    derive: 'entrance',
    remap: { l: '6', t: '6', S: 'O', s: 'o', D: 'N', K: 'N' }
  },

  // 18x18 antlion pit: sunken sand funnel cone with trickling sand grains & waiting jaws at bottom (4 frames)
  antlion_pit: {
    w: 18, h: 18,
    frames: buildAntlionPitFrames()
  },

  // 18x18 spider web: mostly transparent fine silver silk strands stretched over the ground
  web: {
    w: 18, h: 18,
    frames: [[
      '........~.........',
      '.~......_.......~.',
      '..~.._~_~_~_...~..',
      '...~....~....~w...',
      '....~.._~_..~.....',
      '..~..~..~..~...~..',
      '.~....~_w_~....~..',
      '.~....~.~.~.....~.',
      '~_~~w~~~w~~~_~~_~~',
      '.....~..~..~......',
      '.~..~.._~_..~..~..',
      '.~.~....~....~.~..',
      '..~.....~.....~...',
      '..~...~_~_~...~...',
      '.~......~......~..',
      '.~.._~_.~._~_...~.',
      '........~.......~.',
      '........~.........'
    ]]
  },

  // 18x18 living honeypot replete hanging upside-down from a chamber ceiling (cross-section, 4 frames):
  // Clinging dark legs at top (y=0..4) gripping roof, downward-hanging head & slender waist,
  // and massive round translucent glowing amber-gold swollen gaster with stretched d/k/b tergite straps & shifting glint.
  replete: {
    w: 18, h: 18,
    frames: [
      [
        '...kk..k..k..kk...',
        '....dk.d..d.kd....',
        '.....dkdccdkd.....',
        '....ddchLLhcd.....',
        '..kdckd.dd........',
        '..k.kd.dccd.......',
        '.....ddHAAHdd.....',
        '....HHwwAAALHH....',
        '...dkbwLLLLAbbd...',
        '...HHALLLLLLAHH...',
        '..HAAALLLLLLAAAH..',
        '..dkbbALLLLAbbkd..',
        '..HAAyLLLLLLyAAH..',
        '...HAAyyyyyyAAH...',
        '...dkbHAAAAHbkd...',
        '....YHHAAAAHHY....',
        '.....YYHHHHYY.....',
        '......YHHHHY......'
      ],
      [
        '...kk..k..k..kk...',
        '....dk.d..d.kd....',
        '.....dkdccdkd.....',
        '....ddchLLhcd.....',
        '..kdckd.dd........',
        '..k.kd.dccd.......',
        '.....ddHAAHdd.....',
        '....HHAwwLALHH....',
        '...dkbAwLLLAbbd...',
        '...HHALLLLLLAHH...',
        '..HAAALLLLLLAAAH..',
        '..dkbbALLLLAbbkd..',
        '..HAAALLLLLLAAAH..',
        '...HAAyLLLLyAAH...',
        '...dkbHAyyAHbkd...',
        '....YHHAAAAHHY....',
        '.....YYHHHHYY.....',
        '......YHHHHY......'
      ],
      [
        '..kk...k..k..kk...',
        '...kdk.d..d.kd....',
        '.....dkdccdkd.....',
        '....ddchLLhcd.....',
        '.kd.ckd.dd........',
        '.k..kd.dccd.......',
        '.....ddHAAHdd.....',
        '....HHwwLAALHH....',
        '...dkbwLLLLAbbd...',
        '...HHALLLLLLAHH...',
        '..HAAALLLLLLAAAH..',
        '..dkbbALLLLAbbkd..',
        '..HAAALLLLLLAAAH..',
        '...HAAyyLLyyAAH...',
        '...dkbHAAALHbkd...',
        '....YHHAAAAHHY....',
        '.....YYHHHHYY.....',
        '......YHHHHY......'
      ],
      [
        '...kk..k..k..kk...',
        '....dk.d..d.kd....',
        '.....dkdccdkd.....',
        '....ddchLLhcd.....',
        '..kdckd.dd........',
        '..k.kd.dccd.......',
        '.....ddHAAHdd.....',
        '....HHAwLAALHH....',
        '...dkbwLLLLAbbd...',
        '...HHALLLLLLAHH...',
        '..HAAALLLLLLAAAH..',
        '..dkbbALLLLAbbkd..',
        '..HAAyLLLLLLyAAH..',
        '...HAAyyyyyyAAH...',
        '...dkbHAAAAHbkd...',
        '....YHHAAAAHHY....',
        '.....YYHHHHYY.....',
        '......YHHHHY......'
      ]
    ]
  },

  // 12x18 Keeper rally/trail marker pin: naturalist's slender woody twig/pin (d/D/s/t) planted vertically
  // with a crisp fluttering berry-crimson & gold pennant (z/Z/y/w) waving across 4 frames + soft ':' base contact shadow.
  rally_flag: {
    w: 12, h: 18,
    frames: [
      [
        '..dd........',
        '.dywd.......',
        '..tZyyZZ....',
        '..tZwyZZzZz.',
        '..sZyyyZZyzz',
        '..sZZyZzzzdd',
        '..szddZZzz..',
        '..tD..zdd...',
        '..tD........',
        '..sD........',
        '.dsD........',
        '..sD........',
        '..tD........',
        '..sD........',
        '..sD........',
        '.DsdD.......',
        '.:dd::::....',
        '..:::::.....'
      ],
      [
        '..dd........',
        '.dywd.......',
        '..tZZyZ.....',
        '..tZwyZZyy..',
        '..sZyyZZwZzz',
        '..sZZzZzyzzd',
        '..szzddzzz..',
        '..tD...dd...',
        '..tD........',
        '..sD........',
        '.dsD........',
        '..sD........',
        '..tD........',
        '..sD........',
        '..sD........',
        '.DsdD.......',
        '.:dd::::....',
        '..:::::.....'
      ],
      [
        '..dd........',
        '.dywd.......',
        '..tZZZ..yZZ.',
        '..tZwyZzZwZz',
        '..sZyyZZyyyZ',
        '..sZZzzzZZzd',
        '..szzzddzdd.',
        '..tD........',
        '..tD........',
        '..sD........',
        '.dsD........',
        '..sD........',
        '..tD........',
        '..sD........',
        '..sD........',
        '.DsdD.......',
        '.:dd::::....',
        '..:::::.....'
      ],
      [
        '..dd........',
        '.dywd.......',
        '..tZyyZ.....',
        '..tZwyZZzZ..',
        '..sZyyyZZZzz',
        '..sZZyZzzZZd',
        '..szddzZZdd.',
        '..tD...zd...',
        '..tD........',
        '..sD........',
        '.dsD........',
        '..sD........',
        '..tD........',
        '..sD........',
        '..sD........',
        '.DsdD.......',
        '.:dd::::....',
        '..:::::.....'
      ]
    ]
  },

  // 6x8 germinating granary seed sprout (2 frames): cracked golden-ochre seed hull (y/Y/P) at bottom
  // with curving fresh green cotyledon shoot (1/2/3/G) swaying gently above.
  sprout: {
    w: 6, h: 8,
    frames: [
      [
        '...3G.',
        '.2323.',
        '.123..',
        '..23..',
        '..13..',
        '.Yy3Y.',
        '.yPPy.',
        '..Yp..'
      ],
      [
        '..G3..',
        '.3232.',
        '..321.',
        '..32..',
        '..23..',
        '.Yy3Y.',
        '.yPPy.',
        '..pY..'
      ]
    ]
  },

  // 6x6 nocturnal firefly / lantern beetle (4 frames): tiny dark pronotum (d/k/c) + pulsing warm
  // chartreuse-gold lantern abdomen (3/Y/y/A/L/w) cycling dim -> bright -> peak -> soft.
  firefly: {
    w: 6, h: 6,
    frames: [
      [
        '.d..d.',
        '.dkcd.',
        '.dbbd.',
        '..Y3..',
        '..yY..',
        '......'
      ],
      [
        'd..d..',
        '.dkcd.',
        'ddbbdd',
        '.3yy3.',
        '.yAAy.',
        '..33..'
      ],
      [
        '.d..d.',
        '.dkcd.',
        'd3bb3d',
        '3ywwL3',
        '3yLLy3',
        '.3yy3.'
      ],
      [
        '.d..d.',
        '.dkcd.',
        '.dbbd.',
        '.3yL3.',
        '..3y..',
        '..Y...'
      ]
    ]
  }
};

module.exports = { ITEM_SPRITES };
