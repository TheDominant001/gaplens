// Bundle a portable HTML file using only Node built-ins.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="src/style.css">', () => '<style>' + read('src/style.css') + '</style>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_, file) => '<script>' + read(file) + '</script>');
fs.writeFileSync(path.join(root, 'GapLens.html'), html);
