import { mkdirSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
const root="src-tauri/icons/";
mkdirSync(root,{recursive:true});
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
const cat=Buffer.concat;
function chunk(t,d){const a=cat([Buffer.from(t),d]);return cat([u32(d.length),a,u32(crc32(a))])}
function png(n){
 const pixels=Buffer.alloc(n*(4*n+1));
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const a=(x+.5)/n,b=(y+.5)/n,dx=Math.abs(a-.5),dy=Math.abs(b-.5)
  const r=Math.hypot(Math.max(0,dx-.25),Math.max(0,dy-.25))
  const alpha=Math.min(1,Math.max(0,(.19-r)*n+.5))
  const bars=[.06,.145,.235,.115,.175,.072]
  const ink=bars.some((h,i)=>Math.hypot(a-.225-i*.11,Math.max(0,dy-h))<.034)
  const color=ink?(a<.5?[245,255,239]:[147,248,185]):[4,Math.round(125-b*54),Math.round(95-b*33)]
  pixels.set([...color,Math.round(alpha*255)],y*(4*n+1)+1+x*4)
 }
 return cat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',cat([u32(n),u32(n),Buffer.from([8,6,0,0,0])])),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}
const win=png(256)
writeFileSync(root+'icon.png',win)
const head=Buffer.from('00000100010000000000010020000000000016000000','hex')
head.writeUInt32LE(win.length,14)
writeFileSync(root+'icon.ico',cat([head,win]))
const contents=cat(['icp4','icp5','icp6','ic07','ic08','ic09','ic10'].map((type,i)=>{const b=png(16<<i);return cat([Buffer.from(type),u32(b.length+8),b])}))
writeFileSync(root+'icon.icns',cat([Buffer.from('icns'),u32(contents.length+8),contents]))
