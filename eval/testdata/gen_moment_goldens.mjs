// Generates eval/testdata/moment_ext.jsonl from jsonata-js v2.1.0 (which
// allows calling methods on host objects returned by path steps) plus
// moment 2.29.4. Run with TZ=UTC and a fixed now. This script is a development
// tool; the committed JSONL is the testdata.
import fs from 'fs'; import path from 'path'; import os from 'os';
import {createRequire} from 'module'; import {execFileSync} from 'child_process';
const require=createRequire(import.meta.url);
const ROOT=new URL('../..',import.meta.url).pathname;
const NOW=1800000000123;
// Extract jsonata v2.1.0 from the third_party git repository into a temp dir.
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'jsonata210-'));
try {
  const tar=execFileSync('git',['-C',path.join(ROOT,'third_party/jsonata-js'),'archive','v2.1.0'],{maxBuffer:1024*1024*16});
  const tarFile=path.join(tmp,'v.tar');
  fs.writeFileSync(tarFile,tar);
  execFileSync('tar',['-xf',tarFile,'-C',tmp]);
  var j=require(path.join(tmp,'src/jsonata.js'));
} catch(e) { console.error('cannot extract jsonata 2.1.0:',e.message); process.exit(1); }
const moment=require(path.join(ROOT,'third_party/npm/moment/moment.js'));
Date.now=()=>NOW;

const cases=[];
const add=(expr,data)=>{cases.push(data===undefined?{expr}:{expr,data});};
const M=[
 "$moment('2024-01-02T03:04:05Z')",
 "$moment('2024-01-02T03:04:05+08:00')",
 "$moment('2024-01-02')",
 "$moment('x')",
 "$moment(null)",
 "$moment(1704164645000)",
];
// constructors
for(const e of [
 "$moment()","$moment(undefined)","$moment(null)","$moment('')","$moment('2024-01-02')",
 "$moment('2024-01-02T03:04:05Z')","$moment('2024-01-02T03:04:05+08:00')","$moment('2024-01-02T03:04:05.123Z')",
 "$moment(0)","$moment(-1)","$moment(-1.9)","$moment(1.9)","$moment(1704164645000)","$moment(8640000000000000)","$moment(-8640000000000000)",
 "$moment(8640000000000001)","$moment(-8640000000000001)","$moment(NaN)","$moment(1/0)",
 "$moment(true)","$moment(false)","$moment([])","$moment({})","$moment('x')","$moment('2024-13-40')","$moment('2024-02-30')",
 "$moment([2024])","$moment([2024,0])","$moment([2024,0,2])","$moment([2024,0,2,3,4,5,6])","$moment([2024,0,2,3,4,5,6,7])",
 "$moment(['2024-01-02'])","$moment(['2024-01-02','YYYY-MM-DD'])","$moment([true])","$moment([[2024,0,2]])",
 "$moment([99,0,1])","$moment([0,0,1])","$moment([100,0,1])","$moment([2024,1,29])","$moment([2023,1,29])",
 "$moment([2024,12])","$moment([2024,0,32])","$moment([2024,0,2,24,0,0,0])","$moment([2024,0,2,24,0,0,1])",
 "$moment([2024,0,2,-1])","$moment([2024,0,2,0,-1])","$moment([2024.9])","$moment([-1.9])","$moment([' 2024x'])",
 "$moment('2024-01-02','YYYY-MM-DD')","$moment('2024/01/02','YYYY/MM/DD')","$moment('02-01-2024','DD-MM-YYYY')",
 "$moment('2024-01-02', null)","$moment('2024-01-02', 123)","$moment('2024-01-02', true)","$moment(null, 'YYYY')",
 "$moment($moment('2024-01-02'))","$moment('2024-01-02').clone()","$moment(1704164645000, 'YYYY')",
 "$moment('2024-01-02T03:04:05.999Z')","$moment('2024-01-02 03:04:05')","$moment('Tue, 02 Jan 2024 03:04:05 GMT')",
 "$moment('/Date(1704164645000)/')","$moment('/Date(-1)/')","$moment('1970-01-01T00:00:00Z')",
]) add(e);

// object constructor (configFromObject / configFromArray)
for(const e of [
 "$moment({})", "$moment({\"a\":1})", "$moment({\"year\":2024})", "$moment({\"month\":0})",
 "$moment({\"date\":15})", "$moment({\"day\":15})", "$moment({\"hour\":5})", "$moment({\"hours\":5})",
 "$moment({\"minute\":5})", "$moment({\"minutes\":5})", "$moment({\"second\":5})", "$moment({\"seconds\":5})",
 "$moment({\"millisecond\":5})", "$moment({\"milliseconds\":5})", "$moment({\"ms\":5})",
 "$moment({\"y\":2024,\"M\":1,\"D\":2})", "$moment({\"year\":2024,\"month\":1,\"date\":2,\"hour\":3,\"minute\":4,\"second\":5,\"millisecond\":6})",
 "$moment({\"YEAR\":2024,\"Month\":1,\"Date\":2})", "$moment({\"Year\":2024,\"MONTH\":1,\"DAY\":2})",
 "$moment({\"years\":2024,\"months\":1,\"days\":2})", "$moment({\"dates\":2})",
 "$moment({\"year\":'2024',\"month\":'1',\"date\":'2'})", "$moment({\"year\":'2024x',\"date\":' 2 '})",
 "$moment({\"year\":2024,\"month\":1,\"date\":30})", "$moment({\"month\":12})", "$moment({\"date\":32})",
 "$moment({\"date\":0})", "$moment({\"month\":-1})", "$moment({\"year\":0})", "$moment({\"year\":50})",
 "$moment({\"year\":99})", "$moment({\"year\":100})", "$moment({\"year\":-1})",
 "$moment({\"hour\":24})", "$moment({\"hour\":24,\"minute\":1})", "$moment({\"hour\":24,\"minute\":0})",
 "$moment({\"minute\":60})", "$moment({\"second\":60})", "$moment({\"millisecond\":1000})",
 "$moment({\"year\":null,\"month\":null,\"date\":null})", "$moment({\"year\":false,\"month\":1,\"date\":2})",
 "$moment({\"date\":false})", "$moment({\"year\":true})", "$moment({\"year\":{}})", "$moment({\"year\":[2023]})",
 "$moment({\"month\":1.9})", "$moment({\"date\":\"2.9\"})", "$moment({\"year\":2024,\"month\":1,\"date\":2,\"y\":2025})",
 "$moment({\"day\":2,\"date\":3})", "$moment({\"date\":3,\"day\":2})",
 "$moment({\"week\":1,\"quarter\":2})", "$moment({\"year\":2024}, 'YYYY')", "$moment({}, 'YYYY')",
 "$moment({\"year\":2024,\"month\":1,\"date\":2}).format('YYYY-MM-DD HH:mm:ss.SSS')",
 "$moment({\"hours\":5}).utc().format()", "$moment({\"year\":2024}).valueOf()",
]) add(e);

// method calls
const methods=[
 ".format()",".format('YYYY-MM-DD')",".format('YYYY-MM-DD HH:mm:ss.SSS')",".format('MMM D, YYYY h:mm A')",
 ".format('Z ZZ z X x')",".format('dddd dddd Do')",".format('')",".format('YYYY', 'x')",
 ".utc().format()",".utc().format('YYYY-MM-DDTHH:mm:ss Z')",".local().format()",
 ".utcOffset('+08:00').format()",".utcOffset('+08:00').format('YYYY-MM-DD HH:mm Z ZZ')",
 ".utcOffset(480).format()",".utcOffset(8).format()",".utcOffset(-300).format('Z')",
 ".utcOffset('-05:30').format('Z ZZ')",".utcOffset('+0800').format('Z')",".utcOffset('+08').format('Z')",
 ".utcOffset('bad').format('Z')",".utcOffset(0).format('Z')",".utcOffset(-0).format('Z')",
 ".utcOffset(480, true).format()",".utcOffset(480, 1).format()",".utcOffset('+08:00', true).format()",
 ".utcOffset().toString()",".utcOffset('+08:00').utcOffset()",".utcOffset('+08:00').utc().format()",
 ".utcOffset('+08:00').local().format()",".utcOffset({}).format('Z')",".utcOffset(true).format('Z')",
 ".utcOffset(false).format('Z')",".utcOffset(null).format('Z')",".utcOffset(undefined).format('Z')",
 ".utc(true).format()",".utc(false).format()",".utc(1).format()",".local(1).format()",
 ".isValid()",".isValid(1)",".toISOString()",".toISOString(1)",".unix()",".unix(1)",
 ".valueOf()",".valueOf(1)",".clone().format()",".clone(1).format()",".clone().isValid()",
 ".format(null)",".format(false)",".format(0)",".format(undefined)",".format(true)",".format(123)",
 ".format({})",
 ".nope",".nope()",".formatx()",
];
for(const m of M){ for(const meth of methods){ add(m+meth); } }

// chains starting from constructors/other moments
for(const e of [
 "$moment('2024-01-02T03:04:05+08:00').utc().format('YYYY-MM-DD HH:mm')",
 "$moment('2024-01-02T03:04:05+08:00').utc().utcOffset(-300).format()",
 "$moment('2024-01-02T03:04:05Z').utcOffset('+08:00').utcOffset('-05:00').format()",
 "$moment('2024-01-02T03:04:05Z').utcOffset('+08:00').utcOffset('-05:00').utcOffset()",
 "$moment('2024-01-02T03:04:05Z').utcOffset(90).clone().format('Z')",
 "$moment('2024-01-02T03:04:05Z').clone().utcOffset('+08:00').format('Z')",
 "$moment('x').utc().format()","$moment('x').local().format()","$moment('x').utcOffset(480).format()",
 "$moment('x').utcOffset('+08:00').format()","$moment('x').utcOffset()","$moment('x').clone().toISOString()",
 "$moment('x').clone().utcOffset()","$moment('x').unix()","$moment('x').valueOf()","$moment('x').isValid()",
 "$moment(0).utc().format()","$moment(0).local().format()","$moment(0).utcOffset('+08:00').format()",
 "$moment([2024,0,2,3,4,5,6]).utc().format()","$moment([2024,0,2,3,4,5,6]).format()",
]) add(e);

// value contexts
const octx=[
 "$type(%s)","$string(%s)","%s & '!'","%s = %s","%s != %s","$exists(%s)","$boolean(%s)","$not(%s)",
 "[%s, 1]","{'m': %s}","$string([%s])","$string({'m': %s})","%s ? 'T' : 'F'",
 "(%s).format('YYYY')","(%s).isValid()","$count([%s])","$distinct([%s, %s])",
];
for(const m of ["$moment('2024-01-02T03:04:05Z')","$moment('x')","$moment(1704164645000)"])
 for(const t of octx){ if(t.split('%s').length===3) add(t.replace('%s',m).replace('%s',m)); else add(t.replace('%s',m)); }

// equality/in/distinct
for(const e of [
 "$moment('2024-01-02T03:04:05Z') = $moment('2024-01-02T03:04:05Z')",
 "$moment('2024-01-02T03:04:05Z') = $moment('2024-01-02T03:04:05Z').utc()",
 "$moment('2024-01-02T03:04:05Z') != $moment('2024-01-02T03:04:05Z').utc()",
 "($m := $moment('2024-01-02T03:04:05Z'); $m in [$m])",
 "($m := $moment('2024-01-02T03:04:05Z'); $m in [$clone($m)])",
 "$moment('2024-01-02T03:04:05Z') in [$moment('2024-01-02T03:04:05Z')]",
 "$moment('2024-01-02T03:04:05Z') in $moment('2024-01-02T03:04:05Z')",
 "$count($distinct([$moment('2024-01-02T03:04:05Z'),$moment('2024-01-02T03:04:05Z').utc(),$moment('2024-01-02T03:04:05Z')]))",
 "$distinct([$moment('2024-01-02T03:04:05Z'),$moment('2024-01-02T03:04:05Z').utc(),$moment('2024-01-02T03:04:05Z')])",
 "$moment('2024-01-02').format = $moment('2024-01-03').format",
 "$moment('2024-01-02').format != $moment('2024-01-03').utcOffset('+08:00').format",
 "$moment('2024-01-02').format = $moment('2024-01-02').utc",
 "$moment('2024-01-02').nope = $moment('2024-01-02').nope",
]) add(e);

// functions / map / filters / errors / transforms / merge
for(const e of [
 "$map(['2024-01-02','2024-02-03'], $moment)",
 "$map(['2024-01-02','2024-02-03'], $moment).format",
 "$map(['2024-01-02','2024-02-03'], function($v){$moment($v).format('MM')})",
 "$filter([$moment('2024-01-02'),$moment('x')], function($v){$v.isValid()})",
 "$filter([$moment('2024-01-02'),$moment('x')], function($v){$v.isValid()}).format('YYYY-MM-DD')",
 "$filter([1,2,3], function($v){$moment('2024-01-02')})",
 "[1,2,3][$moment('2024-01-02')]",
 "[1,2,3][$moment('x')]",
 "['a','b'][$moment('2024-01-02')]",
 "$merge([$moment('2024-01-02')])",
 "$merge($moment('2024-01-02'))",
 "$merge([$moment('x')])",
 "$merge([$moment('2024-01-02'),{'a':1}])",
 "$merge([{'a':1},$moment('2024-01-02')])",
 "$string($merge([$moment('2024-01-02')]))",
 "$reverse($moment('2024-01-02'))",
 "$shuffle($moment('2024-01-02'))",
 "$append($moment('2024-01-02'),1)",
 "$zip($moment('2024-01-02'),[1,2])",
 "$count($moment('2024-01-02'))",
 "$count($moment('2024-01-02')[])",
 "$type($moment('2024-01-02')[])",
 "$string($clone($moment('2024-01-02')))",
 "$type($clone($moment('2024-01-02')))",
 "$string($clone($moment('x')))",
 "$type($clone($moment('x')))",
 "$clone($moment('2024-01-02')).isValid()",
 "{\"m\":$moment('2024-01-02')} ~> |$|{\"a\":1}|",
 "{\"a\":1} ~> |$|{\"m\":$moment('2024-01-02')}|",
 "{\"m\":$moment('2024-01-02')} ~> |m|{},\"x\"|",
 "{\"m\":$moment('x')} ~> |$|{\"a\":1}|",
 "$moment('2024-01-02') ~> |$|{}|",
 "$moment('2024-01-02') ~> |$|{}, 'format'|",
 "$sum([$moment('2024-01-02')])",
 "$string($moment('2024-01-02'))",
 "$string($moment('x'))",
 "$moment('2024-01-02T03:04:05Z').format(123)",
 "$moment('2024-01-02T03:04:05Z').format(true)",
 "$moment('2024-01-02T03:04:05Z').format({})",
 "$moment('2024-01-02T03:04:05Z').nope()",
]) add(e);

// data-driven expressions
const dataCases=[
 ["$moment(x)",{x:"2024-01-02T03:04:05Z"}],
 ["$moment(x)",{x:null}],
 ["$moment(x)",{x:""}],
 ["$moment(x)",{x:0}],
 ["$moment(x)",{x:1704164645000}],
 ["$moment(x)",{x:[]}],
 ["$moment(x)",{x:{}}],
 ["$moment(x).format('YYYY-MM-DD')",{x:"2024-01-02"}],
 ["$moment(x, 'YYYY-MM-DD').format('DD/MM/YYYY')",{x:"2024-01-02"}],
 ["$type(x)",{x:"2024-01-02"}],
 ["$map(xs, function($v){$moment($v).format('YYYY-MM')})",{xs:["2024-01-02","2024-12-31"]}],
 ["$map(xs, $moment)",{xs:["2024-01-02","2024-02-03"]}],
 ["$count($distinct([$moment(x), $moment(x).utc(), $moment(x)]))",{x:"2024-01-02T03:04:05Z"}],
 ["xs[$moment($).isValid()].format('YYYY-MM-DD')",{xs:["2024-01-02","x","2024-03-04"]}],
 ["{'items': xs.({'d': $moment($).utc().format('YYYY-MM-DD')})}",{xs:["2024-01-02","2024-02-03"]}],
 ["$moment(x) = $moment(y)",{x:"2024-01-02T03:04:05Z",y:"2024-01-02T03:04:05Z"}],
 ["$moment(x) = $moment(y)",{x:"2024-01-02T03:04:05Z",y:"2024-01-03T03:04:05Z"}],
 ["$string($moment(x))",{x:"2024-01-02T03:04:05Z"}],
 ["$string($moment(x))",{x:"bogus"}],
];
for(const [expr,data] of dataCases) add(expr,data);

// Evaluate with jsonata 2.1.0 + moment and write goldens.
const outLines=[];
let mappedTypErrors=0;
for(const c of cases){
  let e;
  try { e=j(c.expr); e.registerFunction('moment', moment); } catch(err) { continue; }
  let rec={expr:c.expr,now:NOW};
  if(c.data!==undefined) rec.data=JSON.stringify(c.data);
  try {
    const r=await e.evaluate(c.data===undefined?{}:structuredClone(c.data));
    if(r===undefined) rec.undef=true;
    else {
      const jv=JSON.stringify(r);
      if(jv===undefined) rec.undef=true;
      else rec.out=jv;
    }
  } catch(err) {
    if(err && err.code){
      rec.err_code=err.code;
      if(err.token!==undefined) rec.err_token=String(err.token);
      if(typeof err.position==='number' && err.position>0) rec.err_pos=err.position;
      if(Object.prototype.hasOwnProperty.call(err,'value')) rec.err_value="(omitted)";
    } else {
      // Raw TypeError from wrong method argument types maps to T0410 in goc.
      const msg=String(err && err.message || err);
      if(msg.includes('format.match')||msg.includes('format.replace')){
        rec.err_code='T0410'; mappedTypErrors++;
      } else { continue; }
    }
  }
  outLines.push(JSON.stringify(rec));
}
const outPath=path.join(ROOT,'eval/testdata/moment_ext.jsonl');
fs.writeFileSync(outPath,outLines.join('\n')+'\n');
console.log('wrote',outLines.length,'golden cases; mapped raw TypeError cases',mappedTypErrors);
