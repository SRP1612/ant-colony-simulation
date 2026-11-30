/* World generation's own randomness: a private seeded RNG stream and coherent value noise.
   Generation draws from these, never from the sim's rnd(), so the surface is a pure function of
   (colony seed, generator version, map size, biome) and a save can regenerate it instead of storing it.
   Integer hashing and plain arithmetic only (no Math trig), so every engine builds the same world. */

/* sfc32, like util/rng.js, but a separate instance per call: generation never shifts the sim's sequence */
export function mkRng(seed){
  let a=0,b=0,c=0,d=1,s=seed>>>0;
  const sm=()=>{s=(s+0x9e3779b9)|0;let z=s;z=Math.imul(z^(z>>>16),0x85ebca6b);z=Math.imul(z^(z>>>13),0xc2b2ae35);return(z^(z>>>16))|0};
  a=sm();b=sm();c=sm();
  const r=()=>{d=(d+1)|0;const t=(((a+b)|0)+d)|0;a=b^(b>>>9);b=(c+(c<<3))|0;c=(c<<21)|(c>>>11);c=(c+t)|0;return(t>>>0)/4294967296};
  for(let i=0;i<12;i++)r();
  return r;
}
/* mixes any number of integers into one 32-bit seed */
export function mixSeed(...v){let h=0x811c9dc5;for(const x of v){h=Math.imul(h^(x|0),0x01000193);h^=h>>>13;h=Math.imul(h,0x5bd1e995);h^=h>>>15}return h>>>0}
/* lattice hash in [0,1) */
export function hash2(x,y,s){
  let h=(Math.imul(x|0,0x27d4eb2d)^Math.imul(y|0,0x165667b1)^Math.imul(s|0,0x9e3779b9))|0;
  h=Math.imul(h^(h>>>15),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);return((h^(h>>>16))>>>0)/4294967296;
}
/* smooth value noise on an integer lattice, in [0,1] */
export function vnoise(x,y,s){
  const ix=Math.floor(x),iy=Math.floor(y),tx=x-ix,ty=y-iy,sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);
  const a=hash2(ix,iy,s),b=hash2(ix+1,iy,s),c=hash2(ix,iy+1,s),d=hash2(ix+1,iy+1,s);
  return a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy;
}
/* fractal sum of octaves, rescaled to roughly [0,1]; sc is the feature size in cells */
export function fbm(x,y,s,sc,oct=3){
  let f=1/sc,amp=1,sum=0,norm=0;
  for(let o=0;o<oct;o++){sum+=amp*vnoise(x*f+o*17.3,y*f-o*9.1,s+o*101);norm+=amp;amp*=.5;f*=2.03}
  return sum/norm;
}
/* Rank-preserving remap: returns a function that maps a value of `src` (the field just built) onto the
   distribution of `ref` (a sample of the field it replaces), so the share of moss, puddles and so on stays
   what the sim was balanced for while the shapes change. Histogram based, O(N). */
export function matchDist(src,ref){
  const B=2048;let lo=Infinity,hi=-Infinity;for(let i=0;i<src.length;i++){const v=src[i];if(v<lo)lo=v;if(v>hi)hi=v}
  const span=hi-lo||1,h=new Float64Array(B+1);for(let i=0;i<src.length;i++)h[Math.min(B,((src[i]-lo)/span*B)|0)]++;
  for(let i=1;i<=B;i++)h[i]+=h[i-1];const n=src.length,R=Float64Array.from(ref).sort(),m=R.length-1;
  return v=>{const t=(v-lo)/span*B,i=Math.min(B,Math.max(0,t|0)),c0=i?h[i-1]:0,q=(c0+(h[i]-c0)*Math.min(1,Math.max(0,t-i)))/n,p=q*m,j=Math.min(m-1,p|0);return R[j]+(R[j+1]-R[j])*(p-j)};
}
