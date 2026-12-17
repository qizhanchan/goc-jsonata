// Generates eval/testdata/decimal_sum.jsonl from decimal.js 10.4.3.
// Cases where decimal.js default precision (20) would round are skipped; the
// exact result is intentionally not rounded by the goc implementation.
import fs from 'fs'; import path from 'path'; import {createRequire} from 'module';
const require=createRequire(import.meta.url);
const ROOT=new URL('../..',import.meta.url).pathname;
const Decimal=require(path.join(ROOT,'third_party/npm/decimal.js/decimal.js'));
const D=Decimal.clone({precision: 1000});
let seed=0x5eed1234;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
function pick(a){return a[Math.floor(rnd()*a.length)];}
function randDecimalStr(){
 const kind=Math.floor(rnd()*10);
 if(kind<5){
  const sign=rnd()<0.45?'-':(rnd()<0.25?'+':'');
  const intLen=1+Math.floor(rnd()*10);
  let int=''; for(let i=0;i<intLen;i++) int+=Math.floor(rnd()*10);
  if(int[0]==='0') int=String(1+Math.floor(rnd()*9))+int.slice(1);
  let frac=''; if(rnd()<0.65){const fl=1+Math.floor(rnd()*8); for(let i=0;i<fl;i++) frac+=Math.floor(rnd()*10);}
  let exp=''; if(rnd()<0.25) exp='e'+(rnd()<0.5?'-':'+')+Math.floor(rnd()*8);
  return sign+int+(frac?'.'+frac:'')+exp;
 } else if(kind<7){
  const prefix=pick(['0x','0b','0o']);
  const base=prefix==='0x'?16:prefix==='0b'?2:8;
  const chars=prefix==='0x'?'0123456789abcdef':prefix==='0b'?'01':'01234567';
  let int=''; for(let i=0;i<1+Math.floor(rnd()*3);i++) int+=chars[Math.floor(rnd()*base)];
  let frac=''; if(rnd()<0.4){for(let i=0;i<1+Math.floor(rnd()*2);i++) frac+=chars[Math.floor(rnd()*base)];}
  let p=''; if(rnd()<0.25) p='p'+(rnd()<0.5?'-':'+')+Math.floor(rnd()*4);
  return (rnd()<0.3?'-':'')+prefix+int+(frac?'.'+frac:'')+p;
 } else if(kind<8){
  const n=Math.floor(rnd()*100000)/1000;
  return rnd()<0.3?String(n):n;
 } else if(kind<9){
  let s=''; const len=2+Math.floor(rnd()*12);
  for(let i=0;i<len;i++){s+=Math.floor(rnd()*10); if(i<len-1&&rnd()<0.25) s+='_';}
  return s;
 } else {
  return pick([0,-0,1,-1,0.1,0.2,0.3,123456789012345,1e15,9007199254740993,0.000001]);
 }
}
function jsonVal(v){return typeof v==='string'?JSON.stringify(v):String(v);}
const lines=[]; let tries=0;
while(lines.length<180 && tries<5000){
 tries++;
 const n=1+Math.floor(rnd()*7);
 const vals=[]; for(let j=0;j<n;j++) vals.push(randDecimalStr());
 const expr='$sum(['+vals.map(jsonVal).join(',')+'])';
 let exact, d20;
 try {
  exact=new D(0); d20=new Decimal(0);
  for(const v of vals){ exact=exact.plus(new D(v)); d20=d20.plus(new Decimal(v)); }
 } catch(e){ continue; }
 if(!exact.isFinite()) continue;
 // Skip if decimal.js default precision rounded differently at any final value.
 if(!exact.eq(d20)) continue;
 // Keep only results whose decimal.js string has <=20 significant digits
 let out=exact.toString();
 if(out==='-0') out='0';
 lines.push(JSON.stringify({expr, now:1800000000123, out}));
}
// Explicit invalid cases.
for(const bad of ['abc',' 1','1 ','','0x','0b2','Infinity ','++1']){
 lines.push(JSON.stringify({expr:'$sum([1, '+JSON.stringify(bad)+'])', now:1800000000123, err_code:'D3030'}));
}
const outPath=path.join(ROOT,'eval/testdata/decimal_sum.jsonl');
fs.writeFileSync(outPath,lines.join('\n')+'\n');
console.log('wrote',lines.length,'sum goldens');
