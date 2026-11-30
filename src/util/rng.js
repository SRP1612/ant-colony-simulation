/* seeded simulation RNG (sfc32): everything that changes the colony draws from rnd(), so a seed replays the same colony.
   Sound variation and purely cosmetic render jitter use Math.random instead, so they never shift the sim's sequence. */
let rA=0,rB=0,rC=0,rD=1;
export function rnd(){rD=(rD+1)|0;const t=(((rA+rB)|0)+rD)|0;rA=rB^(rB>>>9);rB=(rC+(rC<<3))|0;rC=(rC<<21)|(rC>>>11);rC=(rC+t)|0;return(t>>>0)/4294967296}
export function seedRnd(seed){let s=seed>>>0;const sm=()=>{s=(s+0x9e3779b9)|0;let z=s;z=Math.imul(z^(z>>>16),0x85ebca6b);z=Math.imul(z^(z>>>13),0xc2b2ae35);return(z^(z>>>16))|0};rA=sm();rB=sm();rC=sm();rD=1;for(let i=0;i<12;i++)rnd()}
export const rndState=()=>[rA>>>0,rB>>>0,rC>>>0,rD>>>0];
export function setRndState(s){rA=s[0]|0;rB=s[1]|0;rC=s[2]|0;rD=s[3]|0}
export const freshSeed=()=>(Math.random()*4294967296)>>>0;
