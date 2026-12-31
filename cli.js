#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const {parseCSV, study, exportCSV} = require('./src/study');
const usage = 'node cli.js FILE.csv [--gap 3] [--volume 1.5] [--lookback 10] [--horizon 5] [--overlap] [--csv]';
const [file, ...args] = process.argv.slice(2);
if (!file || file === '--help') {
  console.log(usage);
  process.exit(file ? 0 : 1);
}
try {
  const options = {};
  let csv = false;
  while (args.length) {
    const flag = args.shift();
    if (flag === '--overlap') options.skipOverlap = false;
    else if (flag === '--csv') csv = true;
    else if (['--gap', '--volume', '--lookback', '--horizon'].includes(flag)) {
      options[flag.slice(2)] = Number(args.shift());
    } else throw Error('Unknown option: ' + flag);
  }
  const result = study(parseCSV(fs.readFileSync(file, 'utf8')), options);
  process.stdout.write(csv ? exportCSV(result) : JSON.stringify(result, null, 2) + '\n');
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
