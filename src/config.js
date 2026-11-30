/* Settings (S) and the fixed game tables: seasons, maps, presets, species, biomes, predators.
   No storage here: the page loads S from localStorage (src/settings.js) and passes it to the sim, which may run in a
   worker. saveS() tells whoever listens (onSaveS) that S changed: the page stores it, the worker posts it to the page. */
export const VERSION='1.7.0';   // shown on the title screen; tools/build.js checks it matches sw.js
export const QKEY=[null,'seed','berry','meat','leaf','cactus_fruit'],KQ={seed:1,berry:2,meat:3,leaf:4,cactus_fruit:5,honeydew:2};
/* ===================== settings ===================== */
export const S={foodRate:40,decay:40,moist:25,speed:1,overlay:true,sound:true,aggr:30,map:'S',season:'auto',haptics:true,predators:true};
/* fixes up settings from storage or a save: unknown speeds, maps and seasons fall back to the defaults */
export function cleanS(){
  if(![.5,1,2,4,8,16].includes(S.speed))S.speed=1;
  if(!MAPS[S.map])S.map='S';
  if(!['auto','Spring','Summer','Autumn','Winter'].includes(S.season))S.season='auto';
}
const saveHooks=[];
export const onSaveS=f=>{saveHooks.push(f)};
export const saveS=()=>{for(const f of saveHooks)f(S)};
export const SEASONS=['Spring','Summer','Autumn','Winter'],YEAR=540;   // one year ≈ 9 sim minutes
export const SEAS={Spring:{t:17,a:8,rain:1.8,food:1.3,berry:.3,aphid:1.2},Summer:{t:27,a:9,rain:.7,food:1.2,berry:.35,aphid:1.6},
  Autumn:{t:16,a:7,rain:1.1,food:1.7,berry:.45,aphid:.4},Winter:{t:7,a:3,rain:.5,food:.12,berry:.2,aphid:0}};
export const ROMAN=['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
export const MAPS={S:{w:64,name:'Small (terrarium)'},M:{w:96,name:'Medium (backyard)'},L:{w:128,name:'Large (forest floor)'},
  XL:{w:192,name:'XL (meadow)'},XXL:{w:256,name:'XXL (woodland)'}};   // v1.4: XL and XXL hold colonies of thousands
/* ===================== world state ===================== */
export const G=8;   // sky rows above ground in the cross-section
export const CQ=0,CBS=1,CBD=2,CGR=3,CMI=4;   // chamber ids
export const HARD=[1,1,1.3,2.4,.8],ABS=[0,.05,.04,.012,.12,0,0,0,0,0];
export const PRESETS={
  balanced:{name:'Balanced Backyard',desc:'Moderate food, mild rivals, seasons on auto.',s:{foodRate:40,decay:40,moist:25,aggr:30,season:'auto'},start:.06,soldiers:5,pastures:1,food:1},
  drought:{name:'Harsh Drought',desc:'Scarce food, bone-dry soil, fast-fading trails, starts in summer.',s:{foodRate:20,decay:65,moist:5,aggr:30,season:'auto'},start:.27,soldiers:5,pastures:.6,food:.7},
  turf:{name:'Rival Turf War',desc:'Hostile rivals, plenty of berries and aphids, a bigger guard of soldiers.',s:{foodRate:75,decay:40,moist:25,aggr:80,season:'auto'},start:.06,soldiers:14,pastures:2,food:1.2},
  lush:{name:'Lush Paradise',desc:'Abundant food, gentle rivals, rich aphid patches, starts in spring.',s:{foodRate:85,decay:35,moist:45,aggr:10,season:'auto'},start:.02,soldiers:5,pastures:2.5,food:1.5}
};
export const SPECIES={
  harvester:{name:'Harvester ants',short:'Harvester',sub:'Seed gatherers',desc:'Classic seed gatherers with a dry granary.',spd:1,brood:1,sold:.1,dmg:1,burn:1},
  leafcutter:{name:'Leafcutter ants',short:'Leafcutter',sub:'Fungus farmers',desc:'Snip leaves to farm a fungus garden. Keep the soil damp.',spd:1,brood:1,sold:.1,dmg:1,burn:1},
  fire:{name:'Fire ants',short:'Fire ants',sub:'Raiders',desc:'Fast, fierce raiders. Quick brood, many soldiers, always hungry.',spd:1.2,brood:1.3,sold:.18,dmg:1.5,burn:1.3},
  honeypot:{name:'Honeypot ants',short:'Honeypot',sub:'Living larders',desc:'Hang living repletes from deep ceilings to weather long droughts.',spd:1,brood:1,sold:.1,dmg:1,burn:.85}};
export const BIOMES={
  forest:{name:'Temperate forest',short:'Forest',sub:'Temperate',desc:'Moss, leaf litter and mild seasons.',rain:1,rainI:1,rainL:1,dT:0,amp:1,hot:99,aphid:1,beetle:1,dis:1,leaf:1,berry:1,cactus:0,food:1,moss:.52,wet:1,roots:1,worm:1},
  desert:{name:'Arid desert',short:'Desert',sub:'Arid',desc:'Baking noon heat, rare cactus fruit, dry crumbly sand.',rain:.22,rainI:.9,rainL:.7,dT:11,amp:1.5,hot:48,aphid:.15,beetle:.5,dis:.7,leaf:.2,berry:0,cactus:.25,food:1.25,moss:.68,wet:.4,roots:.45,worm:.3},
  jungle:{name:'Tropical jungle',short:'Jungle',sub:'Tropical',desc:'Monsoons, aphids everywhere, beetles and fast rot.',rain:2.3,rainI:1.3,rainL:1.3,dT:5,amp:.6,hot:99,aphid:1.7,beetle:2,dis:1.6,leaf:2,berry:1.3,cactus:0,food:1.2,moss:.4,wet:1.5,roots:1.5,worm:1.5}};
export const CORNERS=[[.16,.11],[.84,.11],[.16,.9],[.84,.9]],CORNER_NAMES=['north-west','north-east','south-west','south-east'];
export const PRED={
  spider:{rate:.004,cd:110,hp:12,prowl:1.2,stalk:2.4,lunge:10,reach:3.4,meals:2,stay:210,bite:1.1},
  bio:{forest:{spider:1,pits:.6},desert:{spider:.3,pits:3},jungle:{spider:1.7,pits:0}},
  pit:{r:1.35,catchP:.32,soldierP:.08,hold:2.2,known:90}
};
