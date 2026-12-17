// Generates regex/testdata/golden.jsonl from the JavaScript reference
// (Node's RegExp). Run from this directory: node gen.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '..', 'golden.jsonl');

// Deterministic PRNG (mulberry32).
let seed = 0x9e3779b9;
function rnd() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function ri(n) { return Math.floor(rnd() * n); }
function pick(a) { return a[ri(a.length)]; }

const atoms = ['a', 'b', 'c', 'A', 'B', '0', '1', '2', ' ', '_', '-', '\\n', '\\t', '\\.', '\\*', '\\+', '\\?', '\\\\', 'é', 'ß', 'Ω'];
const classPieces = ['a', 'b', 'c', 'A', 'Z', '0', '9', 'a-c', 'A-C', '0-2', '\\d', '\\w', '\\s', '\\D', '\\W', '\\S', '-', '_', '\\]', '\\-', '\\.', 'é'];

function genClass() {
  let n = 1 + ri(3);
  let s = '[';
  if (rnd() < 0.35) s += '^';
  for (let i = 0; i < n; i++) s += pick(classPieces);
  s += ']';
  return s;
}

function genEsc() {
  const choices = ['\\d', '\\D', '\\w', '\\W', '\\s', '\\S', '\\x41', '\\x7a', '\\u00e9', '\\u0062', '\\t', '\\n', '\\r', '\\f', '\\v'];
  if (rnd() < 0.2) choices.push('\\cA', '\\cZ');
  return pick(choices);
}

// Generate an AST-ish regex text, tracking capturing group count and names so
// backreferences are usually valid.
function genRegex(depth, state) {
  if (depth <= 0) {
    const r = rnd();
    if (r < 0.5) return pick(atoms);
    if (r < 0.65) return pick(['.', '\\d', '\\w', '\\s', '\\D', '\\W', '\\S']);
    if (r < 0.8) return genClass();
    if (r < 0.9) return pick(['^', '$', '\\b', '\\B']);
    return pick(['\\x41', '\\u0042', '\\u00e9', '\\t', '\\n']);
  }
  const kinds = [
    'concat', 'alt', 'group', 'noncap', 'quant', 'look', 'class', 'atom'
  ];
  const k = pick(kinds);
  switch (k) {
    case 'concat': {
      let n = 2 + ri(3);
      let s = '';
      for (let i = 0; i < n; i++) s += genRegex(depth - 1, state);
      return s;
    }
    case 'alt': {
      let n = 2 + ri(2);
      let parts = [];
      for (let i = 0; i < n; i++) parts.push(genRegex(depth - 1, state));
      return parts.join('|');
    }
    case 'group': {
      // Occasionally named.
      if (rnd() < 0.25) {
        const name = 'g' + state.names.length + '_' + state.ngroups;
        state.ngroups++;
        state.names.push(name);
        return '(?<' + name + '>' + genRegex(depth - 1, state) + ')';
      }
      state.ngroups++;
      const g = state.ngroups;
      const inner = genRegex(depth - 1, state);
      // Sometimes add a backreference to this group or an earlier one.
      let suffix = '';
      if (state.ngroups > 0 && rnd() < 0.15) {
        if (state.names.length && rnd() < 0.3) {
          suffix = '\\k<' + pick(state.names) + '>';
        } else {
          suffix = '\\' + (1 + ri(state.ngroups));
        }
      }
      void g;
      return '(' + inner + ')' + suffix;
    }
    case 'noncap':
      state.ngroups++;
      return '(?:' + genRegex(depth - 1, state) + ')';
    case 'quant': {
      let body = genRegex(depth - 1, state);
      // Avoid quantifying an anchor assertion.
      if (body === '^' || body === '$' || body === '\\b' || body === '\\B') body = 'a';
      const q = pick(['*', '+', '?', '{1,3}', '{2}', '{0,2}', '{1,}', '{2,4}']);
      return body + q + (rnd() < 0.35 ? '?' : '');
    }
    case 'look': {
      const kind = pick(['(?=', '(?!', '(?<=', '(?<!']);
      if (kind.startsWith('(?<')) {
        // Simple lookbehind bodies: single atom, class, or short literal.
        const body = pick(['a', 'b', 'ab', 'a|b', '\\d', '[ab]', 'a+', 'a*']);
        return kind + body + ')';
      }
      const body = genRegex(Math.max(0, depth - 2), state);
      return kind + body + ')';
    }
    case 'class':
      return genClass();
    case 'atom':
    default: {
      let s = pick(atoms);
      if (rnd() < 0.2) s = genEsc();
      return s;
    }
  }
}

function genText(len) {
  const alpha = ['a', 'b', 'c', 'A', 'B', '0', '1', '2', ' ', '_', '-', '\n', '\t', 'é', 'ß', 'Ω', 'ab', '\r\n', '\u2028'];
  let s = '';
  for (let i = 0; i < len; i++) s += pick(alpha);
  return s;
}

function byteOffset(str, utf16Index) {
  return Buffer.byteLength(str.slice(0, utf16Index), 'utf8');
}

function encodeSpan(str, pair) {
  if (!pair) return null;
  return [byteOffset(str, pair[0]), byteOffset(str, pair[1])];
}

const lines = [];
function hasNonBmp(s) {
  for (const ch of s) if (ch.codePointAt(0) > 0xffff) return true;
  return false;
}
function byteBoundaries(s) {
  const out = [0];
  let bytes = 0;
  for (const ch of s) {
    bytes += Buffer.byteLength(ch, 'utf8');
    out.push(bytes);
  }
  return out;
}
function emitCase(pattern, flags, text, fromByte, forceError) {
  // Our engine deliberately treats a code point as one character even without
  // the u flag; skip non-BMP text without u from the shared golden file.
  if (!flags.includes('u') && hasNonBmp(text)) return;
  let re = null;
  let compileError = false;
  try {
    // Use d for group indices and g so lastIndex controls the start of search
    // (JSONata's regexes always have g). The sticky flag y keeps its meaning.
    const baseFlags = flags.includes('g') ? flags : flags + 'g';
    re = new RegExp(pattern, baseFlags + 'd');
  } catch (e) {
    compileError = true;
  }
  if (forceError) compileError = true;
  const rec = { p: pattern, f: flags, s: text };
  if (compileError) {
    rec.e = true;
    lines.push(JSON.stringify(rec));
    return;
  }
  // Convert byte offset to UTF-16 index.
  const buf = Buffer.from(text, 'utf8');
  let units = 0, bytes = 0;
  const fromIdx = Math.max(0, Math.min(fromByte, buf.length));
  while (bytes < fromIdx) {
    const cp = text.codePointAt(units);
    const u = cp > 0xffff ? 2 : 1;
    const b = Buffer.byteLength(text.slice(units, units + u), 'utf8');
    if (bytes + b > fromIdx) break;
    bytes += b;
    units += u;
  }
  re.lastIndex = units;
  let m = null;
  try {
    m = re.exec(text);
  } catch (e) {
    rec.e = true;
    lines.push(JSON.stringify(rec));
    return;
  }
  if (m === null) {
    rec.m = null;
  } else {
    rec.m = [byteOffset(text, m.index), byteOffset(text, m.index + m[0].length)];
    const g = [];
    for (let i = 1; i < m.length; i++) {
      if (m[i] === undefined) g.push(null);
      else if (m.indices && m.indices[i]) g.push(encodeSpan(text, m.indices[i]));
      else g.push(null);
    }
    rec.g = g;
  }
  rec.i = fromIdx;
  lines.push(JSON.stringify(rec));
}

// 1. Hand-written edge cases.
const handPatterns = [
  ['a', ''], ['a+', ''], ['(a+)+$', ''], ['a|b', ''], ['ab|a', ''], ['a*?', ''],
  ['a+?', ''], ['a{2,4}', ''], ['a{2,4}?', ''], ['(a)?', ''], ['(a|(b))+', ''],
  ['(a|(b)){2}', ''], ['(a*)*$', ''], ['(a?)*', ''], ['(a?)+', ''],
  ['(a|)*', ''], ['(a*|b)*c', ''], ['(?:|a)*b', ''], ['(?:|a)+b', ''],
  ['(?=a)a', ''], ['(?!a)b', ''], ['(?<=a)b', ''], ['(?<!a)b', ''],
  ['(?<=(a|ba))c', ''], ['(?<=(ba|a))c', ''], ['(?<=(a|ab))c', ''], ['(?<=(ab|a))c', ''],
  ['(?=(a+))a\\1', ''], ['^(?=(a+))a\\1$', ''], ['(?=(a+?))\\1b', ''],
  ['\\bfoo\\b', ''], ['^.$', 'm'], ['^.$', 'ms'], ['a$', ''], ['a$', 'm'],
  ['\\s', ''], ['\\s+', ''], ['[\\s\\S]', ''], ['[^]', ''], ['[]', ''],
  ['[a-z]+', 'i'], ['[A-Z]+', 'i'], ['k', 'i'], ['\\u212a', 'i'],
  ['(a)\\1', ''], ['(a)\\1', 'i'], ['(.)\\1', 's'], ['(?<x>a)\\k<x>', ''],
  ['\\d+', ''], ['\\w+', ''], ['\\D+', ''], ['\\W+', ''], ['\\S+', ''],
  ['\\x41\\u0062', ''], ['\\u{1F600}', 'u'], ['.', ''], ['.', 's'],
  ['', ''], ['()', ''], ['(?:)', ''], ['a|', ''], ['|a', ''], ['|', ''],
  ['^', ''], ['$', ''], ['^$', ''], ['\\b', ''], ['\\B', ''],
  ['(a|b)*abb', ''], ['(a?){2,}', ''], ['(a?){0,2}', ''], ['(a|b){0,2}?', ''],
  ['(?<=(a)\\1)b', ''], ['(?<=\\1(a))b', ''], ['a(?=b)', ''],
];

const handTexts = ['', 'a', 'aa', 'aaa', 'aaab', 'ab', 'abc', 'bac', 'aab', 'b', 'ba', 'foo', 'xfoo', 'a\nb', 'a\r\nb', '123', 'é', 'ß', 'SS', 'Ω', 'k', 'K', '\u212a', '😀', 'a😀b', '_', ' ', '\ufeff', '\u0085', 'a\u2028b', '\n'];

let handCount = 0;
for (const [p, f] of handPatterns) {
  for (const txt of handTexts) {
    for (const from of [0]) {
      emitCase(p, f, txt, from, false);
      handCount++;
    }
  }
}
for (const [p, f] of [
  ['\\d+', 'i'], ['a', ''], ['(a)', ''], ['a?', ''], ['^', 'm'], ['.', 's'],
  ['(?<=a)b', ''], ['(a)(b)?', ''], ['a', 'y'], ['a+', 'y'], ['a*', 'y'],
  ['a|ab', 'y'], ['a*', ''], ['(a*)b', ''], ['(a)(a)', ''], ['a', 'g'],
]) {
  for (const txt of ['', 'a', 'aa', 'ba', 'aba', 'aab', 'a\nb', 'ába']) {
    for (const from of byteBoundaries(txt)) {
      emitCase(p, f, txt, from, false);
    }
  }
  for (const txt of ['😀a', 'a😀b']) {
    emitCase(p, f, txt, 0, false);
    for (const from of byteBoundaries(txt)) emitCase(p, f, txt, from, false);
  }
}

// 2. Random grammar cases.
let randomCount = 0;
const flagChoices = ['', 'i', 'm', 's', 'u', 'y', 'g', 'im', 'is', 'iy', 'gy', 'imsu', 'im', 'ms', 'sy'];
const textAlphabet = ['a', 'b', 'c', 'A', 'B', '0', '1', '2', ' ', '_', '-', '\n', '\t', 'é', 'ß', 'Ω', '\u212a', '\ufeff', '\u2028', '\u0085', 'ab'];
while (randomCount < 4700) {
  const state = { ngroups: 0, names: [] };
  const pattern = genRegex(3, state);
  let flags = pick(flagChoices);
  // Keep some non-ASCII / newline cases; construct text too.
  let text = '';
  const len = ri(11);
  for (let i = 0; i < len; i++) text += pick(textAlphabet);
  let fromByte = 0;
  if (rnd() < 0.25) {
    // Pick a codepoint boundary.
    const cps = [...text];
    let cut = ri(cps.length + 1);
    let s = cps.slice(0, cut).join('');
    fromByte = Buffer.byteLength(s, 'utf8');
  }
  emitCase(pattern, flags, text, fromByte, false);
  randomCount++;
}

// 3. Invalid patterns (compile errors).
const badPatterns = ['(', ')', '[', '[a', '*', '+', '?', 'a{2,1}', 'a{', '(?<>)', '(?<a>a)(?<a>b)', '\\', '\\x', '\\u12', '[z-a]', '(?P<n>a)', '(?=', '(?<=a', 'a**', 'a{1,2}{3}', '[\\c]'];
for (const p of badPatterns) {
  for (const f of ['', 'u', 'i']) {
    emitCase(p, f, 'abc', 0, false);
  }
}

fs.writeFileSync(outPath, lines.join('\n') + '\n');
console.log('wrote', lines.length, 'cases to', outPath, 'bytes', fs.statSync(outPath).size, 'hand', handCount);
