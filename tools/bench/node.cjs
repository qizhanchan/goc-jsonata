// node node.cjs RULES.json CASES.jsonl BINDINGS ROUNDS JSONATA.js
// The same measurement as main.goc with the JavaScript engine: input bytes -> output bytes,
// rules compiled once, a quarter of the rounds run first to warm up the JIT.
const fs = require('fs'), path = require('path');
const [, , R, C, B, N, J] = process.argv;
const jsonata = require(path.resolve(J));
const globals = {};
for (const f of fs.readdirSync(B)) globals[f.replace('.json', '')] = JSON.parse(fs.readFileSync(path.join(B, f)));
const rules = JSON.parse(fs.readFileSync(R));
const exprs = rules.map(r => jsonata(r.text));
for (const e of exprs) for (const k in globals) e.assign(k, globals[k]);
const cases = fs.readFileSync(C, 'utf8').trim().split('\n').map(l => { const c = JSON.parse(l); return [c.r, Buffer.from(c.data)]; });
(async () => {
	const run = async (n, rec) => {
		for (let r = 0; r < n; r++) for (const [i, d] of cases) {
			const t = rec && process.hrtime.bigint();
			Buffer.from(JSON.stringify(await exprs[i].evaluate(JSON.parse(d.toString()))));
			if (rec) { rec[i] ??= [0, 0]; rec[i][0] += Number(process.hrtime.bigint() - t); rec[i][1]++; }
		}
	};
	await run(Math.max(3, N / 4 | 0));
	const rec = {}, t0 = process.hrtime.bigint();
	await run(+N, rec);
	const el = Number(process.hrtime.bigint() - t0), n = cases.length * N;
	for (const i in rec) console.log('rule', rules[i].file, (rec[i][0] / rec[i][1] / 1000).toFixed(1));
	console.log('total evals', n, 'ns per eval', el / n | 0, 'evals per s', n / el * 1e9 | 0);
})();
