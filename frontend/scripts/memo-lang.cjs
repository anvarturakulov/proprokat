const fs = require('fs');
const path = require('path');
const ts = require('typescript');

function walk(dir, acc = []) {
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name === 'i18n') continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, acc);
    else if (/\.tsx?$/.test(name)) acc.push(full);
  }
  return acc;
}

function calleeName(expr) {
  if (!expr) return '';
  if (ts.isIdentifier(expr)) return expr.text;
  return '';
}

const root = path.join(__dirname, '..', 'app');
let files = 0;

for (const file of walk(root)) {
  const original = fs.readFileSync(file, 'utf8');
  if (!original.includes('memo')) continue;
  const sourceFile = ts.createSourceFile(
    file,
    original,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
  const inserts = [];
  function visit(node) {
    if (ts.isCallExpression(node) && calleeName(node.expression) === 'memo' && node.arguments[0]) {
      const fn = node.arguments[0];
      if (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) {
        if (ts.isBlock(fn.body)) {
          const bodyText = fn.body.getText(sourceFile);
          if (!bodyText.includes('useLang(')) {
            inserts.push(fn.body.getStart(sourceFile) + 1);
          }
        } else {
          console.log('expr body', path.relative(root, file));
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  if (!inserts.length) continue;
  let text = original;
  for (const index of inserts.sort((a, b) => b - a)) {
    text = text.slice(0, index) + ' useLang();' + text.slice(index);
  }
  if (!text.includes("from '@/app/i18n/LanguageProvider'")) {
    const importLine = "import { useLang } from '@/app/i18n/LanguageProvider';\n";
    const directive = text.match(/^(?:\uFEFF)?(['"]use client['"]|['"]use server['"]);?[ \t]*\r?\n/);
    if (directive) {
      const at = directive[0].length;
      text = text.slice(0, at) + importLine + text.slice(at);
    } else {
      text = importLine + text;
    }
  }
  fs.writeFileSync(file, text);
  files += 1;
}

console.log('memo files', files);
