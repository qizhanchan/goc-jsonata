// Generates format/testdata/datetime.jsonl from the JSONata JavaScript
// reference for $fromMillis and $toMillis (run with TZ=UTC).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..', '..', '..');
const datetime = require(path.join(root, 'third_party/jsonata-js/src/datetime.js'));

const outPath = path.resolve(__dirname, '..', 'datetime.jsonl');
const lines = [];

let seed = 0x51f15e77;
function rnd() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function ri(n) { return Math.floor(rnd() * n); }
function pick(a) { return a[ri(a.length)]; }

const fixedNow = new Date(Date.UTC(2020, 0, 2, 3, 4, 5, 678));
// Override Date.now so any reference path that consults the clock sees the
// same fixed timestamp as the environment.
Date.now = () => fixedNow.getTime();
const env = { environment: { timestamp: fixedNow } };

function emitFormat(millis, picture, timezone) {
  const rec = { k: 'df', ms: String(millis) };
  if (picture !== undefined && picture !== null) rec.p = picture;
  if (timezone !== undefined && timezone !== null) rec.tz = timezone;
  try {
    let r;
    if (picture === undefined || picture === null) {
      r = datetime.fromMillis.call(env, millis, undefined, timezone);
    } else if (timezone === undefined) {
      r = datetime.fromMillis.call(env, millis, picture);
    } else {
      r = datetime.fromMillis.call(env, millis, picture, timezone);
    }
    if (typeof r === 'undefined') rec.u = true;
    else rec.r = r;
  } catch (e) {
    rec.e = (e && e.code) || 'ERR';
  }
  lines.push(JSON.stringify(rec));
}


function pictureMarkers(pic) {
  const out = [];
  let i = 0;
  while (i < pic.length) {
    if (pic[i] === '[') {
      if (pic[i + 1] === '[') { i += 2; continue; }
      const close = pic.indexOf(']', i + 1);
      if (close === -1) break;
      const marker = pic.slice(i + 1, close).replace(/\s+/g, '');
      out.push(marker.charAt(0));
      i = close + 1;
      continue;
    }
    i++;
  }
  return out;
}
function pictureHasFullDate(pic) {
  const ms = pictureMarkers(pic);
  const hasY = ms.includes('Y');
  const hasM = ms.includes('M');
  const hasD = ms.includes('D');
  const hasd = ms.includes('d');
  return hasY && ((hasM && hasD) || hasd);
}

function emitParse(text, picture) {
  const rec = { k: 'dp', s: text };
  if (picture !== undefined && picture !== null) rec.p = picture;
  rec.now = String(fixedNow.getTime());
  try {
    let r;
    if (picture === undefined || picture === null) {
      r = datetime.toMillis.call(env, text);
    } else {
      r = datetime.toMillis.call(env, text, picture);
    }
    if (typeof r === 'undefined') rec.u = true;
    else if (typeof r === 'number' && Number.isNaN(r)) {
      if (picture === undefined || picture === null) rec.e = 'D3110';
      else rec.nan = true;
    } else rec.r = String(r);
  } catch (e) {
    rec.e = (e && e.code) || 'ERR';
  }
  lines.push(JSON.stringify(rec));
}

function utcMs(y, mo, d, h = 0, mi = 0, s = 0, ms = 0) {
  return Date.UTC(y, mo - 1, d, h, mi, s, ms);
}

// Representative timestamps.
const millisList = [
  0, 1, -1, 999, -999, 1000, 1521801216617, 1522616700000, 1522703100000,
  utcMs(2000, 2, 29, 12, 34, 56, 789), utcMs(1900, 3, 1, 0, 0, 0, 0),
  utcMs(1900, 2, 28, 23, 59, 59, 999), utcMs(2024, 2, 29, 23, 59, 59, 999),
  utcMs(2015, 12, 31, 0, 0, 0, 0), utcMs(2016, 1, 1, 0, 0, 0, 0),
  utcMs(2016, 1, 4, 0, 0, 0, 0), utcMs(2020, 12, 31, 23, 59, 59, 999),
  utcMs(2021, 1, 1, 0, 0, 0, 0), utcMs(2021, 1, 4, 0, 0, 0, 0),
  utcMs(2004, 12, 31, 12, 0, 0, 0), utcMs(2005, 1, 1, 12, 0, 0, 0),
  utcMs(2005, 1, 3, 12, 0, 0, 0), utcMs(2018, 12, 31, 23, 0, 0, 0),
  utcMs(2019, 1, 1, 0, 0, 0, 0), utcMs(2019, 12, 30, 0, 0, 0, 0),
  utcMs(2027, 1, 1, 0, 0, 0, 0), utcMs(2028, 12, 31, 0, 0, 0, 0),
  utcMs(1984, 8, 21, 5, 6, 7, 8), utcMs(1969, 12, 31, 23, 59, 59, 999),
  utcMs(1970, 1, 1, 0, 0, 0, 1), utcMs(1, 1, 1, 0, 0, 0, 0),
  utcMs(0, 1, 1, 0, 0, 0, 0), utcMs(99, 12, 31, 23, 59, 59, 999),
  utcMs(100, 1, 1, 0, 0, 0, 0), utcMs(-1, 12, 31, 0, 0, 0, 0),
  utcMs(-1, 1, 1, 0, 0, 0, 0), utcMs(-44, 3, 15, 12, 0, 0, 0),
  utcMs(1582, 10, 15, 0, 0, 0, 0), utcMs(1600, 2, 29, 0, 0, 0, 0),
  utcMs(2100, 3, 1, 0, 0, 0, 0), utcMs(2400, 2, 29, 0, 0, 0, 0),
  utcMs(9999, 12, 31, 23, 59, 59, 999), utcMs(-5000, 6, 15, 12, 34, 56, 789),
  8640000000000000, -8640000000000000, 8640000000000000 - 1, -8640000000000000 + 1,
  utcMs(2017, 1, 1, 0, 0, 0, 0), utcMs(2017, 1, 2, 0, 0, 0, 0),
  utcMs(2017, 12, 31, 0, 0, 0, 0), utcMs(2018, 1, 1, 0, 0, 0, 0),
  utcMs(2019, 6, 15, 13, 5, 0, 0), utcMs(2023, 7, 4, 6, 30, 0, 0),
  utcMs(2023, 10, 31, 23, 59, 0, 0), utcMs(2023, 11, 1, 0, 0, 0, 0),
];

const handPictures = [
  undefined,
  'Hello',
  'Year: [Y0001]',
  'Year: <[Y0001]>',
  'Year: <[Y9,999,*]>',
  '[[Year: <[Y0001]>',
  'Year]]: <[Y0001]>',
  '[[Year]]: [[[Y0001]]]',
  '[D#1]/[M#1]/[Y0001]',
  '[F0] [FNn]',
  '[Y0001]-[M01]-[D01]',
  '[M01]/[D01]/[Y0001] at [H01]:[m01]:[s01]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s].[f001][Z01:01t]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s].[f001][Z0101t]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s].[f001][Z01:01]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s].[f001][z01:01t]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s][Z]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s][Z0]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s][z]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s][z01]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s][Z001]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s][Z0001]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s][Z0000]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s][Z00000]',
  '[Y]-[M01]-[D01]T[H01]:[m]:[s][Z010101t]',
  '[D1] [M01] [YI]',
  '[Da] [MA] [Yi]',
  '[D1o] [M01] [Y]',
  '[Yw]',
  '[Dwo] [M01] [Y]',
  '[D1o] [MNn] [Y]',
  '[D1o] [MN] [Y]',
  '[D1o] [MNn] [Y]',
  '[FNn], [D1o] [MNn] [Y]',
  '[FNn], the [Dwo] of [MNn] [Y] [E]',
  '[FNn,3-3], [D1o] [MNn,3-3] [Y] [C]',
  '[F], [D]/[M]/[Y] [h]:[m]:[s] [P]',
  '[PN] [Pn] [P]',
  '[dwo] day of the year',
  '[d] days in [Y0001]',
  '[d001]',
  '[W] [w] [X] [x]',
  '[X]-[W]-[F]',
  '[xNn] [w] [WNn] [XN]',
  '[Y]-[M]-[D] [d] [F] [W] [w] [X] [x]',
  '[D1,2]/[M1,2]/[Y,2]',
  '[D#1,2]/[M1,2]/[Y,2]',
  '[D#1,2]/[M1,2]/[Y0001,2]',
  '[D#1,2]/[M1,2]/[Y##01,2-2]',
  '[D#1,2]/[M1,2]/[Y0001,2-2]',
  '[Y,1-3]',
  '[Y,2-4] [M,2] [D,2]',
  '[f] [f1] [f01] [f001] [f0001] [f00001] [f#] [f##] [f#1]',
  '[f001,2-4] [f,4] [f,0-2] [f00,2-3]',
  '[f000,2] [f000,4] [f0,3]',
  '[f0000]',
  '[fI]',
  '[f1,1-1] [f1,2-2]',
  '[H] [H1] [H01] [h] [h1] [h01] [P]',
  '[m] [m1] [m01] [s] [s1] [s01]',
  '[Y0001]-[M01]-[D01] [E] [C]',
  '[Y01o] [M01o] [D01o]',
  '[YI] [MI] [DI] [Yii]',
  '[Ya] [Ma] [Da] [Yaaa]',
  '[Yw] [Mw] [Dw] [Ww] [ww]',
  '[YN] [MN] [DN] [FN]',
  '[Y Nn] [M Nn,3-3] [D,2-2]',
  '[Y] [Y1] [Y01] [Y001]',
  '[Y0000] [Y######] [Y##00]',
  '[Y,100] [Y,1-100]',
  '[Y,101]',
  '[Y,1000000000]',
  '[[[]]',
  '[Y',
  '[Y] [',
  '[]',
  '[q]',
  '[q1]',
  '[YN]',
  '[Y1,2,3]',
  '[Y1abc]',
  '[M1o] [D1o] [Yw]',
  '[Z] [z] [Z01t] [z01t]',
  '[H01]:[m01]:[s01].[f001][Z01:01t]',
];

// Format hand cases.
for (const p of handPictures) {
  for (const ms of [0, 1521801216617, utcMs(2015, 12, 31, 12, 34, 56, 789), utcMs(-44, 3, 15, 0, 0, 0, 0), utcMs(2024, 2, 29, 23, 59, 59, 999)]) {
    emitFormat(ms, p, undefined);
  }
}
// Timezones.
for (const tz of ['+0100', '-0500', '+0530', '0000', '-0030', '+1400', '-1200', '+0000', '0000']) {
  for (const p of ['[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01][Z]', '[Z01:01] [Z01:01t]', '[z] [z01:01]', '[Z]', '[Z0]', '[H01]:[m01] [Z0001]']) {
    for (const ms of [1521801216617, 1531310400000, 1204405500000, 1230757500000]) {
      emitFormat(ms, p, tz);
    }
  }
}
// All hand millis against a core set of pictures.
const corePics = ['[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01].[f001][Z01:01t]', '[D1o] [MNn] [Yw] [H01]:[m01] [PN]', '[d001] [W] [w] [X] [x] [F]', undefined];
for (const ms of millisList) {
  for (const p of corePics) emitFormat(ms, p, undefined);
}

// Random format pictures.
const components = ['Y', 'M', 'D', 'd', 'F', 'W', 'w', 'X', 'x', 'H', 'h', 'P', 'm', 's', 'f', 'Z', 'z', 'C', 'E'];
const presets = {
  Y: ['1', '01', '001', '0001', '#', '#1', 'I', 'i', 'w', 'W', 'Ww', 'a', 'A', 'N', 'n', 'Nn', '01o'],
  M: ['1', '01', '#', '#1', 'I', 'i', 'w', 'W', 'a', 'A', 'N', 'n', 'Nn', '01o'],
  D: ['1', '01', '#', '#1', 'I', 'i', 'w', 'W', 'a', 'A', 'N', 'n', 'Nn', '01o'],
  d: ['1', '01', '001', '#', 'w', 'W', 'Ww', '01o'],
  F: ['1', 'N', 'n', 'Nn', 'I', 'i', 'a', 'A'],
  W: ['1', '01', '#', 'I', 'i', 'w', 'W', 'Ww', '01o'],
  w: ['1', '01', '#', 'I', 'i', 'w', 'W', 'Ww', '01o'],
  X: ['1', '01', '#', 'I', 'i', 'w', 'W', 'Ww', '01o'],
  x: ['1', '01', '#', 'I', 'i', 'w', 'W', 'N', 'n', 'Nn'],
  H: ['1', '01', '#', 'I', 'i', 'w', 'W', '01o'],
  h: ['1', '01', '#', 'I', 'i', 'w', 'W', '01o'],
  P: ['n', 'N', 'Nn'],
  m: ['1', '01', '#', 'I', 'i', 'w', 'W', '01o'],
  s: ['1', '01', '#', 'I', 'i', 'w', 'W', '01o'],
  f: ['1', '01', '001', '0001', '00001', '000001', '#', '##', '#1', '000', 'I'],
  Z: ['1', '01', '001', '0001', '01:01', '01:01t', '0101', '010101t', '0000', '00000', '0'],
  z: ['1', '01', '001', '0001', '01:01', '01:01t', '0101', '0'],
  C: ['n', 'N', 'Nn'],
  E: ['n', 'N', 'Nn'],
};
const widths = ['', ',2', ',3-3', ',1-4', ',*', ',*,3', ',2-*', ',100'];
const literals = ['-', '/', ' ', ':', 'T', '.', 'Z', ' at ', ', ', ' [', ']', '(', ')', 'x', '0', ']]', '[[', 'é'];
function genMarker() {
  const c = pick(components);
  let s = '[' + c + pick(presets[c]) + pick(widths) + ']';
  // Occasionally a presentation2 modifier.
  if (rnd() < 0.15 && !s.includes(',')) {
    s = s.replace(/\]$/, pick(['a', 't', 'c', 'o']) + ']');
  }
  return s;
}
function genDatePicture() {
  let s = '';
  const n = 1 + ri(5);
  for (let i = 0; i < n; i++) {
    if (rnd() < 0.45) s += pick(literals);
    s += genMarker();
  }
  if (rnd() < 0.3) s += pick(literals);
  return s;
}
function randomMillis() {
  const r = rnd();
  if (r < 0.4) return pick(millisList);
  if (r < 0.6) {
    const y = -5000 + ri(15000);
    const mo = 1 + ri(12);
    const d = 1 + ri(28);
    const h = ri(24), mi = ri(60), se = ri(60), ms = ri(1000);
    const v = utcMs(y, mo, d, h, mi, se, ms);
    return Number.isFinite(v) ? v : 0;
  }
  if (r < 0.8) return Math.floor((rnd() * 2 - 1) * 1e13);
  return Math.floor((rnd() * 2 - 1) * 8.63e15);
}
while (lines.filter(l => l.includes('"k":"df"')).length < 3100) {
  const p = genDatePicture();
  const ms = randomMillis();
  const tz = rnd() < 0.2 ? pick(['+0100', '-0500', '+0530', '0000', '-0030', '+1400']) : undefined;
  emitFormat(ms, p, tz);
}
// Add selected invalid/error cases more heavily.
for (const p of ['[q]', '[Y', '[]', '[Y,101]', '[Y,1000000000]', '[q1]', '[FN]', '[Y0001] [Z00000]', '[fI]']) {
  for (const ms of [0, 1521801216617]) emitFormat(ms, p, undefined);
}

// ---- parse cases ----
const parsePictures = [
  undefined,
  '[Y1]', '[Y0001]', '[Y0001]-[M01]-[D01]', '[Y]-[M]-[D]',
  '[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01]',
  '[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01].[f001]',
  '[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01].[f1][Z]',
  '[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01][Z01:01]',
  '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] [Z]',
  '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] [z]',
  '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] [z01]',
  '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] [Z0001]',
  '[Y0001]-[d001]', '[Y]-[d]', '[Y0001]-[d001]T[H01]:[m01]:[s01]',
  '[Y1] [M01] [D01]', '[D1] [M01] [Y0001]', '[M01]/[D01]/[Y0001]',
  '[D#1]/[M#1]/[Y0001]', '[D1o] [M01] [Y0001]', '[0001]-[01]-[01]',
  '[Y01]-[M01]-[D01]', '[Y1]-[M1]-[D1] [H1]:[m1]:[s1] [P]',
  '[Y0001]-[M01]-[D01] [h]:[m] [P]', '[Y0001]-[M01]-[D01] [h01]:[m01] [P] [s01]',
  '[D1o] [MNn] [Y0001]', '[D1] [MNn,3-3] [Y0001]', '[D1o] [MN] [Y0001]',
  '[FNn], [D1o] [MNn] [Y0001]', '[FNn,3-3], [D1o] [MNn,3-3] [Y0001]',
  '[D1] [M01] [YI]', '[D1] [Mi] [YI]', '[D1] [M01] [Yi]',
  '[Da] [MA] [Yi]', '[Da] [Ma] [Ya]', '[D1] [M01] [Yw]',
  '[Dw] [MNn] [Yw]', '[Dwo] [MNn] [Yw]', '[DWwo] [MNn] [Yw]',
  '[Yw]-[Mw]-[Dw]', '[Yw]-[Mwo]-[Dwo]', '[Yw]-[Mw]-[Dw] [H01]:[m01]:[s01]',
  '[D1] [MNn] [Y0001] [H01]:[m01]:[s01].[f001]',
  '[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01].[f1][Z]',
  '[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01].[f01,1-3][Z]',
  '[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01].[f001,2-4][Z]',
  '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] UTC[Z]',
  '[X]-[W]-[F]', '[X]-[x]-[w]-[F1]', '[Y0001]-[M01]-[D01] [F] [W] [w]',
  '[Y0001]-[M01]-[D01] [d]',
  '[Y0001]-[M01]-[D01] [C] [E]',
  '[Y,4-4]-[M,2-2]-[D,2-2]', '[Y,2-4]-[M,2]-[D,2]',
  '[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01] [Z0101]',
  '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] [z01:01]',
  '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] [Z01:01t]',
  '[Y]-[M]-[D] [H]:[m]:[s].[f] [Z]',
  '[Y]-[M]-[D] [H]:[m]:[s].[f1] [Z]',
  '[Y]-[M]-[D] [H]:[m]:[s].[f#] [Z]',
  '[Y]-[M]-[D] [H]:[m]:[s].[f01] [Z]',
  '[Y]-[M]-[D] [H]:[m]:[s].[f001][Z]',
  '[Y]-[M]-[D] [h]:[m]:[s] [PN]',
  '[Y]-[M]-[D] [h]:[m]:[s] [Pn]',
  '[Y] [M] [D]', '[Y0001][M01][D01]', '[Y][M01][D01]',
  '[Y0001]-[M01]-[D01] [H01][m01][s01]',
  '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01].[f001] [Z]',
  '[Y]-[M]-[D] [H]:[m]',
];

// Build parse cases from formatted timestamps for each picture.
let parseCount = 0;
for (const p of parsePictures) {
  for (let k = 0; k < 22 && parseCount < 1900; k++) {
    let ms = pick(millisList);
    if (k >= 12) ms = utcMs(-2000 + ri(6000), 1 + ri(12), 1 + ri(28), ri(24), ri(60), ri(60), ri(1000));
    let text;
    try {
      if (p === undefined) text = datetime.fromMillis.call(env, ms);
      else text = datetime.fromMillis.call(env, ms, p);
    } catch (e) {
      continue;
    }
    if (typeof text !== 'string') continue;
    emitParse(text, p);
    parseCount++;
    // Variants: uppercase/lowercase for names, mutated strings to test
    // non-matches, whitespace.
    if (k % 4 === 0) {
      emitParse(text.toUpperCase(), p);
      parseCount++;
    }
    if (k % 5 === 0) {
      emitParse(text.toLowerCase(), p);
      parseCount++;
    }
    if (k % 7 === 0) {
      const bad = text + 'x';
      emitParse(bad, p);
      parseCount++;
    }
    if (k % 9 === 0) {
      const spaced = ' ' + text + ' ';
      emitParse(spaced, p);
      parseCount++;
    }
    if (k % 11 === 0) {
      emitParse('irrelevant string', p);
      parseCount++;
    }
  }
}
// Explicit timezone offset parse texts.
for (const p of ['[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01][Z]', '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] [Z]', '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] [z]', '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] [Z0001]', '[Y0001]-[M01]-[D01] [H01]:[m01]:[s01] [z01]']) {
  for (const text of [
    '2020-09-09T08:00:00+02:00', '2020-09-09T08:00:00-05:00', '2020-09-09T08:00:00Z',
    '2020-09-09T08:00:00+0530', '2020-09-09 08:00:00 +02:00',
    '2020-09-09 08:00:00 GMT-05:00', '2020-09-09 12:00:00 +0530',
    '2020-09-09 12:00:00 GMT-5', '2020-09-09 12:00:00 GMT+0530',
    '2020-09-09 08:00:00 -00:30', '2020-09-09 08:00:00 +0000',
    '2020-09-09 08:00:00 z', 'bad',
  ]) {
    emitParse(text, p);
    parseCount++;
  }
}
// ISO default parse cases.
for (const text of [
  '1970-01-01T00:00:00.001Z', '2018-02-01T09:42:13.123+0000', '2017-10-30',
  '2017-10-30T15:28:34Z', '2018', '2018-02', '2018-02-03 11:15:33',
  '201802', '01-02-2018', '2018-02-03T11:15:33.123456Z',
  '2018-02-03T11:15:33+05:30', '2018-02-03T11:15:33-0500',
  '2018-02-03T11:15:33', '9999-12-31T23:59:59.999Z',
  '0000-01-01T00:00:00Z', 'foo', '', '2018-13-01', '2018-02-30T00:00:00Z',
  '2018-02-03T24:00:00Z', '2018-02-03T11:15:33.999+14:00',
  '1977-14-22T03:24Z', '0589-00-04T00:00Z', '1929-17-25T13:11Z',
  '2018-01-00', '2018-01-32', '2018-02-03T24:00:01Z', '2018-02-03T00:00:00+24:00',
  '2018-02-03T00:00:00+23:59', '2018-01-01Z', '2018T00:00:00Z',
]) {
  emitParse(text, undefined);
  parseCount++;
}
// Parse errors and hostile cases.
const parseErrorPics = ['[q]', '[YN]', '[Y', '[]', '[Y,101]', '[Y,1000000000]', '[f1][f1][f1][f1][f1][f1][f1]', '[Dw][Dw][Dw][Dw][Dw][Dw][Dw]'];
for (const p of parseErrorPics) {
  emitParse('2020-01-02', p);
  emitParse('111111111111111111111111111111111111111111111111111111111111111111111111111x', p);
  parseCount += 2;
}
// Adjacent variable-width markers and ReDoS cases.
for (const p of ['[f1][f1][f1][f1][f1][f1][f1]', '[f#][f#][f#][f#][f#][f#][f#]', '[MNn][MNn][MNn][MNn][MNn][MNn][MNn]', '[Dw][Dw][Dw][Dw][Dw][Dw][Dw][Dw][Dw][Dw][Dw][Dw]', '[Y]0[M01][D01]', '[H01]:[m01]:[s01].[f001][Y0001]-[M01]-[D01]']) {
  for (const text of ['20190011', '12:00:00.5002018-01-01', '111111111111111111111111111111111111111111111111111111111111111111111111111x', 'oneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneoneonex']) {
    emitParse(text, p);
    parseCount++;
  }
}
// Fill up to at least 2100 parse cases with random full-date pictures/texts.
while (lines.filter(l => l.includes('"k":"dp"')).length < 2100) {
  const p = genDatePicture();
  // Require full Y M D or Y d markers in the picture.
  if (!pictureHasFullDate(p)) continue;
  const hasZ = pictureMarkers(p).includes('Z') || pictureMarkers(p).includes('z');
  if (hasZ && rnd() < 0.5) continue;
  const ms = utcMs(-2000 + ri(6000), 1 + ri(12), 1 + ri(28), ri(24), ri(60), ri(60), ri(1000));
  let text;
  try {
    text = datetime.fromMillis.call(env, ms, p);
  } catch (e) {
    continue;
  }
  if (typeof text !== 'string' || text.length > 120) continue;
  emitParse(text, p);
  if (rnd() < 0.2) emitParse(text + pick(['', 'x', '9']), p);
}

fs.writeFileSync(outPath, lines.join('\n') + '\n');
const df = lines.filter(l => l.includes('"k":"df"')).length;
const dp = lines.filter(l => l.includes('"k":"dp"')).length;
console.log('wrote', lines.length, 'cases:', df, 'formatDateTime,', dp, 'parseDateTime; bytes', fs.statSync(outPath).size);
