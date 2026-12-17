// Dates close to the usual ISO form: every variation of separators, digits,
// fractions and offsets. node iso.cjs SEED [N]   (needs TZ=UTC and ./drv)
const {spawnSync}=require('child_process');const NM=__dirname+'/../../../third_party/npm/';
const NOW=1800000000123,RD=Date;globalThis.Date=class extends RD{constructor(...a){a.length?super(...a):super(NOW)}static now(){return NOW}};
const moment=require(NM+'moment');moment.suppressDeprecationWarnings=true;moment.now=()=>NOW;
let seed=+process.argv[2];const R=n=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)%n},pick=a=>a[R(a.length)];
const d=(w,m)=>String(R(m)).padStart(R(12)?w:w-1,'0'),odd=(a,b)=>R(14)?a:pick(b);
const gen=()=>{let s=pick(['2024','1999','2000','1900','0001','0000','9999','0099',d(4,10000)])+odd('-',['/','','.',' '])+d(2,R(9)?13:20)+odd('-',['/','','.'])+d(2,R(9)?32:40);if(R(5)){s+=odd(pick(['T',' ']),['t','  ','-','_',''])+d(2,R(9)?25:30);if(R(9)){s+=odd(':',['','.'])+d(2,R(9)?60:70);if(R(4)){s+=odd(':',['','.'])+d(2,R(9)?60:70);if(R(2))s+=pick(['.','.','.',','])+String(R(10**(1+R(9))))}}}
if(R(2))s+=odd('',[' '])+pick(['Z','z','+08:00','-0530','+14','-00:00','+99:99','+1:00','UTC','GMT','+08:0','+080','-01-02','PM']);if(!R(20))s=pick([' ','\t','x'])+s;if(!R(20))s+=pick([' ','\n','x']);return s};
const N=+(process.argv[3]||200000),q=Array.from({length:N},gen),sh=m=>(m.isValid()?String(m.valueOf()):'invalid')+'|'+m.format(),w=q.map(a=>sh(moment(a)));
const g=spawnSync('./drv',{input:q.map(a=>JSON.stringify({op:'p',a})).join('\n')+'\n',maxBuffer:1<<30}).stdout.toString().split('\n');
const bad=q.map((a,i)=>[a,w[i],g[i]]).filter(x=>x[1]!==x[2]);console.log('iso',N,'distinct',new Set(q).size,'valid',w.filter(x=>!x.startsWith('invalid')).length,'bad',bad.length);bad.sort((a,b)=>a[0].length-b[0].length).slice(0,12).forEach(x=>console.log('  ',JSON.stringify(x[0]),'want',x[1],'got',x[2]));process.exit(bad.length?1:0);
