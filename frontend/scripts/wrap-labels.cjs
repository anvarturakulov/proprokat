const fs = require('fs');
const path = require('path');

function walk(dir, acc = []) {
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name === 'i18n') continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, acc);
    else if (full.endsWith('.tsx')) acc.push(full);
  }
  return acc;
}

const root = path.join(__dirname, '..', 'app');
let changed = 0;
for (const file of walk(root)) {
  let text = fs.readFileSync(file, 'utf8');
  if (!text.includes('>{label}<')) continue;
  const next = text.replace(/>\{label\}</g, '>{t(label)}<');
  if (next === text) continue;
  let withImport = next;
  if (!withImport.includes("from '@/app/i18n/t'") && !withImport.includes('from "@/app/i18n/t"')) {
    const importLine = "import { t } from '@/app/i18n/t';\n";
    const directive = withImport.match(/^(?:\uFEFF)?(['"]use client['"]|['"]use server['"]);?[ \t]*\r?\n/);
    if (directive) {
      const index = directive[0].length;
      withImport = withImport.slice(0, index) + importLine + withImport.slice(index);
    } else {
      withImport = importLine + withImport;
    }
  }
  fs.writeFileSync(file, withImport);
  changed += 1;
}
console.log('label files', changed);
