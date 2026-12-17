// budget accounting, stalled readers, old versions under concurrency
import {spawn,execFileSync} from 'child_process';import http from 'http';import net from 'net';import fs from 'fs';import os from 'os';
const dir=fs.mkdtempSync(os.tmpdir()+'/ji-');const port=18000+Math.floor(Math.random()*9000);const M=1<<20;
const c=spawn(process.argv[2],['--addr','127.0.0.1:'+port,'--data-dir',dir,'--max-body','4M','--max-inflight','8M','--read-timeout','2s','--write-timeout','2s','--version-cache','4'],{stdio:['ignore','ignore','pipe']});let log='';c.stderr.on('data',d=>log+=d);const sl=ms=>new Promise(r=>setTimeout(r,ms));await sl(500);
const call=(m,p,b,h={})=>new Promise(res=>{const r=http.request({host:'127.0.0.1',port,method:m,path:p,headers:{...(b!==undefined?{'content-length':Buffer.byteLength(b)}:{}),...h}},x=>{const s=[];x.on('data',d=>s.push(d));x.on('end',()=>res({s:x.statusCode,h:x.headers,b:Buffer.concat(s).toString()}))});r.on('error',e=>res({s:String(e.code)}));r.end(b)});
const ok=(n,v,i='')=>console.log(v?'ok  ':'FAIL',n,i);
await call('PUT','/v1/rules/r',JSON.stringify({expression:'a'}));
const hold=head=>{const s=net.connect(port,'127.0.0.1');let a='';s.on('data',d=>a+=d);s.on('error',()=>{});s.ans=()=>a;s.write(head);return s};
const H=`POST /v1/rules/r/evaluate HTTP/1.1\r\nHost: x\r\nContent-Length: ${4*M}\r\n\r\n`,CH='POST /v1/rules/r/evaluate HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\n\r\n';
// full budget -> 503, health open, then given back by: client gone, timeout, malformed chunk, normal end
let a=hold(H),b=hold(CH);await sl(100);let r=await call('POST','/v1/rules/r/evaluate','{"a":1}');ok('budget full -> 503 + Retry-After',r.s===503&&r.h['retry-after'],r.s);ok('health while full',(await call('GET','/healthz')).s===200);
a.destroy();b.destroy();await sl(200);ok('back after clients left',(await call('POST','/v1/rules/r/evaluate','{"a":1}')).s===200);
a=hold(H);b=hold(CH);await sl(2800);r=await call('POST','/v1/rules/r/evaluate','{"a":1}');ok('back after read timeout',r.s===200,r.s);
for(let i=0;i<200;i++){const s=hold(CH+'zz\r\n');if(i%20==0)await sl(20)}await sl(300);ok('back after 200 malformed chunked',(await call('POST','/v1/rules/r/evaluate','{"a":1}')).s===200);
for(let i=0;i<300;i++){const s=hold(H.replace(String(4*M),'100000')+'{');await sl(1);s.destroy()}await sl(300);
const big=JSON.stringify({a:'x'.repeat(4*M-100)});const two=await Promise.all([call('POST','/v1/rules/r/evaluate',big),call('POST','/v1/rules/r/evaluate',big)]);ok('whole budget usable after 300 aborts',two.every(x=>x.s===200),two.map(x=>x.s).join());
let bad=0;for(let i=0;i<50;i++){const q=await Promise.all(Array.from({length:8},()=>call('POST','/v1/rules/r/evaluate','{"a":7}')));bad+=q.filter(x=>x.s!==200).length}ok('no leak in 400 normal requests',bad===0,bad);
r=await call('POST','/v1/rules/r/evaluate',Buffer.alloc(5*M,97));ok('over the limit 413',r.s===413||/EPIPE|ECONNRESET/.test(r.s),r.s+' '+(r.b??'').slice(0,60));
// a client that never reads a 4 MB answer
const st=net.connect(port,'127.0.0.1');st.on('error',()=>{});st.pause();let gone=0;const t0=Date.now();st.write(`POST /v1/evaluate HTTP/1.1\r\nHost: x\r\nContent-Length: ${46}\r\n\r\n`+'{"expression":"$pad(\\"\\",9000000,\\"x\\")","a":1}'.slice(0,46).padEnd(46));await sl(100);
const eb=JSON.stringify({expression:'$pad("",9000000,"x")'});const s2=net.connect(port,'127.0.0.1');s2.on('error',()=>{});s2.pause();await new Promise(r=>s2.on('connect',r));const stalledPort=s2.localPort;s2.write(`POST /v1/evaluate HTTP/1.1\r\nHost: x\r\nContent-Length: ${eb.length}\r\n\r\n${eb}`);await sl(200);const was=execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(c.pid),'-iTCP']).toString().includes(':'+stalledPort+' ');await sl(3800);const open=execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(c.pid),'-iTCP']).toString().split('\n').filter(l=>l.includes('ESTABLISHED')&&l.includes(':'+stalledPort+' ')).length;ok('stalled reader is dropped',was&&open===0,'was '+was+' open '+open);
// slow evaluation longer than the write timeout still gets its answer
r=await call('POST','/v1/evaluate',JSON.stringify({expression:'($f:=function($n){$n=0?0:$f($n-1)};$count($map([1..200000],function($i){$f(60)})))'}));ok('evaluation beyond the write timeout answers',[200,422].includes(r.s),r.s+' '+r.b.slice(0,80));
// versions
for(let v=2;v<=20;v++)await call('PUT','/v1/rules/r',JSON.stringify({expression:`a + ${v}`}));const out=await Promise.all(Array.from({length:2000},(_,i)=>{const v=1+i%20;return call('POST','/v1/rules/r/evaluate?version='+v,'{"a":1}').then(x=>x.s===200&&JSON.parse(x.b).result===(v===1?1:1+v)||x.s+x.b)}));ok('2000 evaluations over 20 versions, cache 4',out.every(x=>x===true),out.find(x=>x!==true));
for(const v of['0','-1','21','abc','99999999999999999999','1.5',''])console.log('   version',JSON.stringify(v),(await call('POST','/v1/rules/r/evaluate?version='+v,'{"a":1}')).s);
const f=fs.readdirSync(dir,{recursive:true}).filter(x=>String(x).endsWith('.json')).sort();fs.writeFileSync(dir+'/'+f[0],'{broken');await Promise.all(Array.from({length:30},(_,i)=>call('POST','/v1/rules/r/evaluate?version='+(10+i%8),'{"a":1}')));const all=[];for(let v=1;v<=20;v++)all.push((await call('POST','/v1/rules/r/evaluate?version='+v,'{"a":1}')).s);ok('one broken old file -> one 500',all.filter(x=>x===500).length===1&&all.filter(x=>x===200).length===19,all.join());
ok('alive',c.exitCode===null);c.kill('SIGTERM');await sl(1500);ok('clean exit',c.exitCode===0,c.exitCode);fs.rmSync(dir,{recursive:true});process.exit();
