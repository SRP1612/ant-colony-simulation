/* v1.4 save slots on disk: a snapshot (save.js) as one compact binary record, gzip-compressed when the browser has
   CompressionStream. A big map's snapshot is mostly grids (XXL: 137k cells x about 67 bytes), and IndexedDB would
   otherwise store every one of them raw. Layout: 4-byte header length, then the snapshot minus its grids as JSON, then
   each grid's bytes, 4-byte aligned. Works in the page, in the worker and in Node. Older slots (plain snapshot objects)
   still load: unpackSave() hands them back as they are. */
export const SAVE_FORMAT='antsim-bin/1';
const GRID_BOXES=['a','F'];   // v1.5 rival-scale: F (the saved navigation fields) is packed like the map layers in a
const TA={Float32Array,Uint8Array,Int8Array,Int16Array,Uint16Array,Int32Array,Uint32Array,Uint8ClampedArray,Float64Array};
async function gzip(u8,on){
  const st=new Blob([u8]).stream().pipeThrough(on?new CompressionStream('gzip'):new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(st).arrayBuffer());
}
const canGz=()=>typeof CompressionStream==='function'&&typeof DecompressionStream==='function'&&typeof Blob==='function'&&typeof Response==='function';
/* snapshot -> {format, gz, raw (bytes before compression), buf (ArrayBuffer)} */
export async function packSave(d){
  const grids=[],head={...d};let off=0;
  for(const box of GRID_BOXES){if(!d[box]||typeof d[box]!=='object')continue;head[box]={};
    for(const [k,v] of Object.entries(d[box])){if(!ArrayBuffer.isView(v)){head[box][k]=v;continue}
      const n=v.byteLength;head[box][k]={__g:v.constructor.name,o:off,n:v.length};grids.push([off,v]);off+=(n+3)&~3}}
  const js=new TextEncoder().encode(JSON.stringify(head)),hl=(js.length+3)&~3,out=new Uint8Array(4+hl+off);
  new DataView(out.buffer).setUint32(0,js.length,true);out.set(js,4);
  for(const [o,v] of grids)out.set(new Uint8Array(v.buffer,v.byteOffset,v.byteLength),4+hl+o);
  if(canGz()){const z=await gzip(out,true);return{format:SAVE_FORMAT,gz:true,raw:out.length,buf:z.buffer.byteLength===z.length?z.buffer:z.slice().buffer}}
  return{format:SAVE_FORMAT,gz:false,raw:out.length,buf:out.buffer};
}
/* whatever a slot holds -> a snapshot (old slots are snapshots already) */
export async function unpackSave(o){
  if(!o||o.format!==SAVE_FORMAT)return o;
  let u8=new Uint8Array(o.buf);if(o.gz){if(!canGz())throw new Error('this browser can’t open compressed saves');u8=await gzip(u8,false)}
  const jl=new DataView(u8.buffer,u8.byteOffset,u8.byteLength).getUint32(0,true),hl=(jl+3)&~3,base=4+hl;
  const d=JSON.parse(new TextDecoder().decode(u8.subarray(4,4+jl)));
  for(const box of GRID_BOXES)if(d[box]&&typeof d[box]==='object')for(const [k,v] of Object.entries(d[box]))if(v&&v.__g){const C=TA[v.__g];if(!C)throw new Error('unknown grid type '+v.__g);
    d[box][k]=new C(u8.buffer.slice(u8.byteOffset+base+v.o,u8.byteOffset+base+v.o+v.n*C.BYTES_PER_ELEMENT))}
  return d;
}
