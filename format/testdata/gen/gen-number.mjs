// Generates format/testdata/numbers.jsonl from the JSONata JavaScript
// reference for $formatNumber, $formatInteger and $parseInteger.
// Run from this directory: TZ=UTC node gen-number.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..', '..', '..');
const functions = require(path.join(root, 'third_party/jsonata-js/src/functions.js'));
const datetime = require(path.join(root, 'third_party/jsonata-js/src/datetime.js'));

const outPath = path.resolve(__dirname, '..', 'numbers.jsonl');
const lines = [];

let seed = 0x12345678;
function rnd() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function ri(n) { return Math.floor(rnd() * n); }
function pick(a) { return a[ri(a.length)]; }

function valString(v) {
  if (Number.isNaN(v)) return 'NaN';
  if (v === Infinity) return 'Infinity';
  if (v === -Infinity) return '-Infinity';
  if (Object.is(v, -0)) return '0';
  return String(v);
}

function encodeOptions(opts) {
  const o = {};
  for (const k of Object.keys(opts)) o[k] = opts[k];
  return o;
}

function emitFormatNumber(v, picture, opts) {
  const rec = { k: 'fn', v: valString(v), p: picture };
  if (opts && Object.keys(opts).length) rec.o = encodeOptions(opts);
  try {
    const r = functions.formatNumber(v, picture, opts);
    rec.r = r;
  } catch (e) {
    rec.e = (e && e.code) || 'ERR';
  }
  lines.push(JSON.stringify(rec));
}

function emitFormatInteger(v, picture) {
  const rec = { k: 'fi', v: valString(v), p: picture };
  try {
    const r = datetime.formatInteger(v, picture);
    rec.r = r;
  } catch (e) {
    rec.e = (e && e.code) || 'ERR';
  }
  lines.push(JSON.stringify(rec));
}

function emitParseInteger(text, picture) {
  const rec = { k: 'pi', s: text, p: picture };
  try {
    const r = datetime.parseInteger(text, picture);
    if (typeof r === 'undefined') rec.u = true;
    else rec.r = Number.isNaN(r) ? 'NaN' : String(r);
  } catch (e) {
    rec.e = (e && e.code) || 'ERR';
  }
  lines.push(JSON.stringify(rec));
}

// ---- formatNumber pictures ----
const digitFamilies = ['0', '١', '۰', '०', '０'];
const pics = [
  '#,##0', '#,##0.00', '0000', '0.0', '0.00', '#.##', '.00', '#.00', '###.###',
  '0e0', '0.0e0', '00.000e0', '00.000e000', '#.00e0', '#.##e0', '0.0e+0',
  '0%', '#0.0%', '0.0‰', '###pm', 'USD #,##0.00', 'PREFIX#00.000###SUFFIX',
  '#,##,##0.00', '9,999.99', '9,9,99.99', '9,999.999,999', '#,######',
  '0,00,000.00', '#.##.##0,00', '#.##,###', '#0', '#', '#.#', '##0.##',
  '0.###e0', '#.###e0', '.0e0', '0e000', '#,###e0', '00#,###', '###0',
  '000.000', '##,###,##0.00', '0.0000', '#0.0#', '000,000.000###;###,###.000###',
];
for (const z of digitFamilies) {
  pics.push(z.repeat(3) + '.' + z.repeat(2));
  pics.push('#' + z + ',' + z + z + z);
}
const specialPics = [
  "AAA.AAA", "AeAAA", "---", "#;#", "#.0.0", "#0%%", "#0‰‰", "#0%‰",
  ".e0", "0+.e0", "0,.e0", "0,", "0,,0", "0#.e0", "#0.#0e0", "#0.0e0%",
  "#0.0e0,0", "#0.0e0e0", "0%0", "0‰‰", "0%‰", "abc", "", "#e", "#e#",
  "#0e#", "#0#e0", "0.0e0;0.0e0;0.0e0", "#,##0;", ";#,##0",
];
for (const p of specialPics) pics.push(p);

const optVariants = [
  undefined,
  { 'decimal-separator': ',', 'grouping-separator': '.' },
  { 'decimal-separator': ',', 'grouping-separator': ' ' },
  { 'minus-sign': '~', 'infinity': 'INF', 'NaN': 'nan' },
  { 'percent': 'pct', 'per-mille': 'pm' },
  { 'zero-digit': '٥' },
  { 'zero-digit': '0' },
  { 'digit': '@', 'grouping-separator': '_' },
  { 'exponent-separator': 'E', 'minus-sign': '−' },
  { 'pattern-separator': '|' },
  { 'grouping-separator': '٬', 'decimal-separator': '٫', 'zero-digit': '٠' },
  { 'infinity': 'unendlich', 'NaN': 'keine Zahl' },
];

const values = [
  0, 1, -1, 2, -6, 42, -42, 123, 1234, -1234, 12345.6, -12345.6,
  0.5, -0.5, 0.005, 0.0049, 0.015, 0.025, 0.035, 0.045, 0.055, 0.14,
  0.4857, 9.99, 9.5, 10.5, 11.5, 12.5, 99.96, 100, 999.999, 99999.999,
  0.1, 0.2, 0.3, 0.30000000000000004, 0.99999, 1.005, 2.675, 1.0005,
  1234.5678, 1234.56789, 12345678.9, 123412345678.9,
  1000, 1000000, 123456789, 999999999, 123456789012,
  1e-7, 1e-6, 1e-12, 1e-20, 1.5e-7, 2.5e-10,
  1e20, 1e21, 1e-21,
  9007199254740992, 9007199254740991, -9007199254740992,
  NaN, Infinity, -Infinity,
];

// Hand cases: all values against basic pictures and option sets.
const basicPics = ['#,##0', '#,##0.00', '0000', '0.0', '0.00', '0e0', '0.0e0', '0%', '0.0‰', '0', '#', '#0.00', '00.000e000'];
for (const v of values) {
  for (const p of basicPics) {
    // Avoid scaling values whose exact product differs from double rounding.
    if ((p.includes('%') || p.includes('‰')) && Math.abs(v) * 1000 > 2 ** 53) continue;
    emitFormatNumber(v, p, undefined);
  }
}
// All pictures against a spread of values.
for (const p of pics) {
  for (const v of [0, 1, -1, 12345.6, -12345.6, 0.5, 0.14, 9.995, 1e-7, 123456.789, 999.999, NaN, Infinity, -Infinity]) {
    if ((p.includes('%') || p.includes('‰') || p.includes('pm') || p.includes('%')) && Math.abs(v) * 1000 > 2 ** 53) continue;
    emitFormatNumber(v, p, undefined);
  }
}
// Options.
for (const o of optVariants) {
  if (!o) continue;
  for (const p of ['#,##0.00', '#,##0', '0.0e0', '0%', '###pm', '0.00‰', '#;-#', '0', '#,##0.0;', '0.00']) {
    for (const v of [0, 1, -1, 1234.5, -1234.5, 0.14, 0.4857, Infinity, -Infinity, NaN, 1.5e-7]) {
      if ((p.includes('%') || p.includes('‰') || p.includes('pm')) && Math.abs(v) * 1000 > 2 ** 53) continue;
      emitFormatNumber(v, p, o);
    }
  }
}
// Invalid error pictures against several values.
for (const p of specialPics.slice(21)) {
  emitFormatNumber(20, p, undefined);
  emitFormatNumber(-20, p, undefined);
  emitFormatNumber(1.5, p, { 'decimal-separator': ',', 'grouping-separator': '.' });
}
// Random formatNumber.
const randomPics = [];
function genNumPicture() {
  const r = rnd();
  if (r < 0.10) return pick(pics);
  let s = '';
  if (rnd() < 0.25) s += pick(['$', 'USD ', 'pre', '-', '+', 'EUR ']);
  const digits = pick(['0', '9', '١', '٠', '０']);
  const hash = rnd() < 0.5 ? '#' : '';
  const intLen = 1 + ri(5);
  let intPart = '';
  for (let i = 0; i < intLen; i++) intPart += rnd() < 0.5 ? digits : hash || '0';
  if (intPart === '') intPart = digits;
  // Optionally insert grouping separators.
  if (rnd() < 0.5) {
    const sep = pick([',', '.', ' ', '٬', '_']);
    let out = '';
    for (let i = 0; i < intPart.length; i++) {
      if (i > 0 && rnd() < 0.35) out += sep;
      out += intPart[i];
    }
    intPart = out;
  }
  s += intPart;
  if (rnd() < 0.7) {
    const dec = pick(['.', ',', '٫']);
    let frac = '';
    const flen = 1 + ri(4);
    for (let i = 0; i < flen; i++) frac += rnd() < 0.5 ? digits : hash || '0';
    s += dec + frac;
  }
  if (rnd() < 0.25) {
    s += pick(['e', 'E']) + pick(['0', '00', '000']);
  }
  if (rnd() < 0.2) s += pick(['%', '‰']);
  if (rnd() < 0.25) s += pick([' suffix', 'X', ' €']);
  return s;
}
while (lines.filter(l => l.includes('"k":"fn"')).length < 3200) {
  const v = (rnd() < 0.2 ? -1 : 1) * (rnd() < 0.5 ? Math.floor(rnd() * 1e6) / (10 ** ri(5)) : rnd() * 1e6);
  let p = genNumPicture();
  let opts = rnd() < 0.15 ? pick(optVariants) : undefined;
  // Skip random pictures that use comma decimal with default options in ways
  // that are invalid? No: both sides record the error identically.
  if ((p.includes('%') || p.includes('‰')) && Math.abs(v) * 1000 > 2 ** 53) continue;
  // Avoid values whose decimal text our parser classifies as Big due to
  // precision beyond a double.
  if (Math.abs(v) > 2 ** 53) continue;
  emitFormatNumber(v, p, opts);
}

// ---- formatInteger ----
const intPics = [
  '0', '0000', '###0', '###0', '000;o', '0;o', '#0;o', '###0;o', '#,##0',
  '#,##,##0', '#:###,##0', '##,##,##0', 'I', 'i', 'W', 'Ww', 'w', 'w;o',
  'W;o', 'A', 'a', '###١', '###０', '##0０', '000,000', '0;c', 'I;o',
  '٠٠٠٠', '١', '０', '#٬##٠', '0;o', '#;o',
];
const intValues = [
  0, 1, 2, 3, 5, 11, 12, 13, 20, 21, 27, 28, 34, 99, 100, 123, 555, 730,
  919, 1000, 1001, 1984, 3731, 12340, 123456, 1000000, 1234567890,
  1000000000001, 1234567890123, 1000000000000000, 1e7, 1e7 + 1,
  -1, -3, -12, -99, -1000, -1e15, 12.6, -12.6, 12.4,
];
// Hand formatInteger cases.
for (const p of intPics) {
  for (const v of intValues) {
    if (Math.abs(v) > 2 ** 53 && !Number.isInteger(v)) continue;
    if (p === 'w' || p === 'W' || p === 'Ww' || p === 'w;o' || p === 'W;o') {
      if (Math.abs(v) > 2 ** 53) continue;
    }
    emitFormatInteger(v, p);
  }
}
// Irregular grouping and ordinals.
for (const p of ['#,##0', '#,###,##0', '#:###,##0', '##,##,##0', '0,00,000', '00#,##0', '##0;o', '000;o', 'A', 'a', 'I', 'i', 'Ww']) {
  for (let i = 0; i < 35; i++) {
    let v = ri(2000000);
    if (rnd() < 0.3) v = -v;
    if (rnd() < 0.2) v = v + rnd();
    emitFormatInteger(v, p);
  }
}
// Invalid integer pictures.
for (const p of ['#', '', 'abc', '0;', '.;', 'I;x', 'a;o', 'w;c', '0x']) {
  for (const v of [1, 12, 1e7]) emitFormatInteger(v, p);
}

// ---- parseInteger ----
const parsePics = [
  '0', '000', '0000', '###0', '0;o', '000;o', '#0;o', '###0;o', '#,##0',
  '#:###,##0', '##,##,##0', 'I', 'i', 'W', 'Ww', 'w', 'w;o', 'W', 'A', 'a',
  '###١', '###０', '١', '０', '000,000', '0;c',
];
const wordTexts = [
  'zero', 'one', 'twelve', 'twenty', 'twenty-two', 'twenty second', 'one hundred',
  'one hundred and five', 'nine hundred ninety-nine', 'one thousand', 'one thousand and one',
  'twelve thousand three hundred and forty-five', 'one million', 'one hundred thousand',
  'ten billion trillion trillion trillion', 'one trillion and first', 'twelfth',
  'twentieth', 'one hundredth', 'two thousand and twentieth', 'first', 'third', 'ninety-ninth',
  'bad words', '', 'one hundred, five',
];
const romanTexts = ['I', 'IV', 'IX', 'XIV', 'XL', 'XC', 'CD', 'CM', 'MCMLXXXIV', 'MMXVIII', 'III', 'MMMCMXCIX', 'MMXXIV'];
const letterTexts = ['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA', 'KN', 'FZPH', 'XFD', 'ZZZ', 'a', 'l', 'z', 'aa', 'kn', 'fzph'];
const numTexts = [
  '0', '1', '12', '123', '0123', '1,234', '12,345,678', '1.234.567', '1234th', '1st', '2nd', '3rd', '11th', '12th',
  '21st', '22nd', '23rd', '123rd', '28th', '١٢٣٤٠', '١٬٢٣٤', '１２３４０', 'abc', '', '12abc', '  -42', '3.14',
  'abc123', '123abc', '1,2,3', '999999999999999', '1234567890123',
];
// Hand parseInteger cases.
for (const p of ['w', 'W', 'Ww', 'w;o']) {
  for (const t of wordTexts) emitParseInteger(t, p);
}
for (const p of ['I', 'i']) {
  for (const t of romanTexts) emitParseInteger(t, p);
  for (const t of ['mcmlxxxiv', 'mmxviii', 'iii', 'abc']) emitParseInteger(t, p);
}
for (const p of ['A', 'a']) {
  for (const t of letterTexts) emitParseInteger(t, p);
}
for (const p of parsePics) {
  if (p === '0;c') {
    emitParseInteger('50', p);
    continue;
  }
  if (p === 'w' || p === 'W' || p === 'Ww' || p === 'w;o') continue;
  if (p === 'I' || p === 'i' || p === 'A' || p === 'a') continue;
  for (const t of numTexts) emitParseInteger(t, p);
}
// Random parseInteger.
const digitSamples = ['0', '1', '2', '3', '7', '9', '١', '٢', '٩', '０', '９'];
const sepSamples = [',', '.', '٬', ' ', ''];
const suffixSamples = ['', 'st', 'nd', 'rd', 'th'];
while (lines.filter(l => l.includes('"k":"pi"')).length < 600) {
  const p = pick(parsePics);
  if (p === '0;c') continue;
  if (p === 'w' || p === 'W' || p === 'Ww' || p === 'w;o') {
    const t = pick(wordTexts) + (rnd() < 0.1 ? ' ' + pick(wordTexts) : '');
    emitParseInteger(t, p);
    continue;
  }
  if (p === 'I' || p === 'i') {
    emitParseInteger(pick(romanTexts), p);
    continue;
  }
  if (p === 'A' || p === 'a') {
    emitParseInteger(pick(letterTexts), p);
    continue;
  }
  let t = '';
  const len = 1 + ri(9);
  for (let i = 0; i < len; i++) {
    t += rnd() < 0.25 ? pick(sepSamples) : pick(digitSamples);
  }
  if (p.includes('o')) t += pick(suffixSamples);
  if (rnd() < 0.1) t = pick(['-', '+']) + t;
  emitParseInteger(t, p);
}

fs.writeFileSync(outPath, lines.join('\n') + '\n');
const fn = lines.filter(l => l.includes('"k":"fn"')).length;
const fi = lines.filter(l => l.includes('"k":"fi"')).length;
const pi = lines.filter(l => l.includes('"k":"pi"')).length;
console.log('wrote', lines.length, 'cases:', fn, 'formatNumber,', fi, 'formatInteger,', pi, 'parseInteger; bytes', fs.statSync(outPath).size);
