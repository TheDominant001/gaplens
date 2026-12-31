'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {study, parseCSV, exportCSV, median} = require('../src/study');
const sampleCSV = require('../src/sample');
const root = path.join(__dirname, '..');
const text = 'date,open,close,volume\n2025-01-01,100,100,100\n2025-01-02,103,140,150\n2025-01-03,200,220,10';
const run = (csv, options = {}) => study(parseCSV(csv), {lookback: 1, horizon: 1, ...options});

test('thresholds include equality and the first return starts next open', () => {
  const r = run(text);
  assert.equal(r.events.length, 1);
  assert.deepEqual(r.events[0].path, [0, 10]);
  assert.equal(r.events[0].entryDate, '2025-01-03');
  assert.equal(r.medianPct, 10);
  assert.equal(r.positivePct, 100);
});
test('both criteria must pass', () => {
  assert.equal(run(text, {gap: 3.1}).events.length, 0);
  assert.equal(run(text, {volume: 1.51}).events.length, 0);
});
test('no partial return paths at end of sample', () => {
  const r = run(text, {horizon: 2});
  assert.equal(r.counts.incomplete, 1);
  assert.equal(r.positivePct, null);
  assert.deepEqual(r.medianPath, [null, null, null]);
});
test('zero volume baselines are excluded', () => {
  assert.equal(run(text.replace(',100,100,100', ',100,100,0')).counts.zeroBaseline, 1);
});
test('volume median uses only preceding sessions', () => {
  const csv = text.replace('2025-01-01', '2024-12-31,100,100,50\n2025-01-01');
  assert.equal(run(csv, {lookback: 2}).events[0].rvol, 2);
});
test('skip overlap per symbol and allow entry after prior exit', () => {
  const csv = 'symbol,date,open,close,volume\n' + ['A','B'].flatMap(s =>
    Array.from({length: 6}, (_, i) => s + ',2025-02-0' + (i+1) + ',105,100,50')).join('\n');
  const opts = {volume: 1, horizon: 2};
  const r = run(csv, opts);
  assert.equal(r.counts.overlaps, 2);
  assert.equal(r.events.length, 4);
  assert.equal(r.positivePct, 0);
  assert.deepEqual(r.events.filter(e => e.symbol === 'A').map(e => e.date), ['2025-02-04','2025-02-02']);
  assert.equal(run(csv, {...opts, skipOverlap: false}).events.length, 6);
});
test('fields can be quoted, unsorted and mixed case', () => {
  const csv = 'OPEN,Date,Volume,Close,Note\r\n2,2025-01-04,20,2,"one, two"\r\n1,2025-01-03,10,1,"ok"';
  assert.equal(parseCSV(csv).get('SERIES')[0].open, 1);
});
test('bad headers, missing prices, invalid dates and duplicates are rejected', () => {
  for (const csv of [text.replace('volume','open'), text.replace('close','price'),
    text.replace('103',''), text.replace('103','0'), text.replace('103','NaN'),
    text.replace('01-03','02-30'), text.replace('01-03','01-02'), text.replace('103','"103')]) {
    assert.throws(() => parseCSV(csv));
  }
});
test('reject spreadsheet formulas in symbols', () => {
  assert.throws(() => parseCSV('symbol,date,open,close,volume\n=2+2,2025-01-01,1,1,1'), /symbol/);
});
test('invalid windows are rejected', () => {
  for (const horizon of [0, -1, 1.2, 251, NaN]) assert.throws(() => run(text, {horizon}));
});
test('median leaves the input intact', () => {
  const v = [5, 1, 0, 12];
  assert.equal(median(v), 3);
  assert.deepEqual(v, [5, 1, 0, 12]);
  assert.equal(median([]), null);
});
test('export includes dates, prices and return', () => {
  assert.equal(exportCSV(run(text)).split('\n')[1], 'SERIES,2025-01-02,3,1.5,2025-01-03,200,2025-01-03,220,10');
});
test('checked-in fixture matches the deterministic browser demo', () => {
  const demo = fs.readFileSync(path.join(root, 'examples/demo.csv'), 'utf8').replaceAll('\r\n','\n');
  assert.equal(sampleCSV(), demo);
  const r = study(parseCSV(demo));
  assert.equal(r.events.length, 58);
  assert.equal(r.counts.overlaps, 14);
  assert.equal(r.medianPct.toFixed(2), '2.01');
});
test('CLI matches library output and rejects unknown flags', () => {
  const cli = (...args) => spawnSync(process.execPath, ['cli.js','examples/demo.csv',...args], {cwd:root,encoding:'utf8'});
  assert.equal(cli('--csv').stdout, exportCSV(study(parseCSV(sampleCSV()))));
  assert.equal(JSON.parse(cli('--gap','99').stdout).events.length, 0);
  assert.equal(cli('--oops').status, 1);
});
