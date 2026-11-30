const fs = require('fs');
const path = require('path');

function walk(dir, acc = []) {
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name === 'i18n' || name === 'scripts') continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, acc);
    else if (/\.(tsx|ts)$/.test(name)) acc.push(full);
  }
  return acc;
}

const roots = [
  path.join(__dirname, '..', 'app'),
  path.join(__dirname, '..', '..', 'backend', 'src'),
];

const keys = new Set();
const callRe = /t\(\s*(["'])((?:\\.|(?!\1)[\s\S])*?)\1/g;
const quoteRe = /(["'])([^"'\\\n]*[\u0400-\u04FF][^"'\\\n]*)\1/g;

for (const root of roots) {
  if (!fs.existsSync(root)) continue;
  for (const file of walk(root)) {
    const text = fs.readFileSync(file, 'utf8');
    let match;
    const calls = new RegExp(callRe.source, 'g');
    while ((match = calls.exec(text))) {
      const value = match[2].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\'/g, "'");
      if (value.trim()) keys.add(value);
    }
    const quotes = new RegExp(quoteRe.source, 'g');
    while ((match = quotes.exec(text))) {
      const value = match[2].trim();
      if (value.length > 1 && value.length < 500) keys.add(value);
    }
  }
}

const list = [...keys].sort((a, b) => a.localeCompare(b, 'ru'));
const outDir = path.join(__dirname, 'chunks');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(__dirname, 'to-translate.json'), JSON.stringify(list, null, 2));
const size = 250;
let n = 0;
for (let i = 0; i < list.length; i += size) {
  fs.writeFileSync(path.join(outDir, `chunk-${n}.json`), JSON.stringify(list.slice(i, i + size), null, 2));
  n += 1;
}
console.log('keys', list.length, 'chunks', n);
