// Hand-crafted res-2 item and entrance sprites (19 sprites total).
// Every item has a unique silhouette and zero dark shadow pixels underneath.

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

  // 18x18 rival entrance: cooler, greyer, lighter stone-ash crater rim so it pops on leaf litter
  rival_entrance: {
    w: 18, h: 18,
    frames: [[
      '.....OO6666OO.....',
      '...OO666666OOOO...',
      '..O6666OOOOOOOoO..',
      '.O66OOOOooooOOooO.',
      '.O6OOooNNNNNoOOoo.',
      'O66OoNN00000NNOooN',
      'O66ON00000000NOooN',
      'O6OON000000000OooN',
      'O6OON000000000OooN',
      'O6OONN00000000OooN',
      'OO6ONN0000000NOooN',
      '.O6OOooN0000oOOoo.',
      '.OoOOOOooooOOOOoo.',
      '..OoOOOOOOOOOOoo..',
      '..OooOOOOOOOoooN..',
      '...NoooOOOOoooN...',
      '....NNooooooNN....',
      '......NNNNNN......'
    ]]
  }
};

module.exports = { ITEM_SPRITES };
