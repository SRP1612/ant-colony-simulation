/* Small math helpers and constants shared by the sim and the renderer. */
export const PI=Math.PI,TAU=PI*2,INF=1e9,DT=1/30;
export const clamp=(v,a,b)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t;
/* deterministic math for the simulation: Math.sin, cos, atan2 and exp differ in the last bit between JS engines and
   versions (Chrome 158 and Node 24 disagree on about 1 in 30 inputs), which would make the same seed grow a different
   colony in a Web Worker on another browser or in Node. These are fdlibm's algorithms using only + - * / (exact in
   IEEE double on every engine), accurate to about 1 ulp. Rendering and sound keep using Math. */
const f64=new Float64Array(1),u32=new Uint32Array(f64.buffer);   // little-endian on every browser engine and Node
const pow2=k=>{u32[0]=0;u32[1]=(k+1023)<<20;return f64[0]};   // 2^k for -1022<=k<=1023
function dkSin(x){const z=x*x,v=z*x,r=8.33333333332248946124e-03+z*(-1.98412698298579493134e-04+z*(2.75573137070700676789e-06+z*(-2.50507602534068634195e-08+z*1.58969099521155010221e-10)));return x+v*(-1.66666666666666324348e-01+z*r)}
function dkCos(x){const z=x*x,r=z*(4.16666666666666019037e-02+z*(-1.38888888888741095749e-03+z*(2.48015872894767294178e-05+z*(-2.75573143513906633035e-07+z*(2.08757232129817482790e-09+z*-1.13596475577881948265e-11))))),hz=.5*z,w=1-hz;return w+(((1-w)-hz)+z*r)}
export function dsin(x){if(!(Math.abs(x)<1e8))return Math.sin(x);const n=Math.round(x*6.36619772367581382433e-01),y=(x-n*1.57079632673412561417e+00)-n*6.07710050650619224932e-11;switch(n&3){case 0:return dkSin(y);case 1:return dkCos(y);case 2:return -dkSin(y);default:return -dkCos(y)}}
export function dcos(x){if(!(Math.abs(x)<1e8))return Math.cos(x);const n=Math.round(x*6.36619772367581382433e-01),y=(x-n*1.57079632673412561417e+00)-n*6.07710050650619224932e-11;switch(n&3){case 0:return dkCos(y);case 1:return -dkSin(y);case 2:return -dkCos(y);default:return dkSin(y)}}
export function dexp(x){
  if(!(Math.abs(x)<700))return Math.exp(x);
  const k=Math.round(x*1.44269504088896338700e+00),hi=x-k*6.93147180369123816490e-01,lo=k*1.90821492927058770002e-10,r=hi-lo,t=r*r;
  const c=r-t*(1.66666666666666019037e-01+t*(-2.77777777770155933842e-03+t*(6.61375632143793436117e-05+t*(-1.65339022054652515390e-06+t*4.13813679705723846039e-08))));
  return(1-((lo-(r*c)/(2-c))-hi))*pow2(k);
}
const AT_HI=[4.63647609000806093515e-01,7.85398163397448278999e-01,9.82793723247329054082e-01,1.57079632679489655800e+00],AT_LO=[2.26987774529616870924e-17,3.06161699786838301793e-17,1.39033110312309984516e-17,6.12323399573676603587e-17];
function datan(x){
  let a=Math.abs(x),id;if(a!==a)return x;if(a>=7.3786976294838206e19)return x<0?-AT_HI[3]:AT_HI[3];
  if(a<.4375){if(a<3.7252902984e-09)return x;id=-1}
  else if(a<1.1875){if(a<.6875){id=0;a=(2*a-1)/(2+a)}else{id=1;a=(a-1)/(a+1)}}
  else if(a<2.4375){id=2;a=(a-1.5)/(1+1.5*a)}else{id=3;a=-1/a}
  const z=a*a,w=z*z,s1=z*(3.33333333333329318027e-01+w*(1.42857142725034663711e-01+w*(9.09088713343650656196e-02+w*(6.66107313738753120669e-02+w*(4.97687799461593236017e-02+w*1.62858201153657823623e-02))))),
    s2=w*(-1.99999999998764832476e-01+w*(-1.11111104054623557880e-01+w*(-7.69187620504482999495e-02+w*(-5.83357013379057348645e-02+w*-3.65315727442169155270e-02))));
  if(id<0){const v=a-a*(s1+s2);return x<0?-v:v}
  const v=AT_HI[id]-((a*(s1+s2)-AT_LO[id])-a);return x<0?-v:v;
}
export function datan2(y,x){
  if(y!==y||x!==x)return NaN;
  if(!Number.isFinite(x)||!Number.isFinite(y))return Math.atan2(y,x);
  if(y===0)return x>0||Object.is(x,0)?y:(Object.is(y,-0)?-3.141592653589793:3.141592653589793);
  if(x===0)return y>0?1.5707963267948966:-1.5707963267948966;
  const z=datan(Math.abs(y/x));
  if(x>0)return y<0?-z:z;
  return y<0?(z-1.2246467991473531772e-16)-3.141592653589793:3.141592653589793-(z-1.2246467991473531772e-16);
}
export const jit=(i,s)=>(((Math.imul(i+1,2654435761)^Math.imul(s,40503))>>>0)%1000/1000-.5)*.5;   // deterministic ±0.25
