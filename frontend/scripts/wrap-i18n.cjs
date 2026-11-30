const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const CYR = /[\u0400-\u04FF]/;
const ROOT = path.join(__dirname, '..', 'app');
const SKIP_DIR = new Set(['i18n', 'node_modules', '.next']);
const WRAP_CALLS = new Set(['alert', 'confirm', 'prompt', 'showMessage']);

function walk(dir, acc = []) {
  for (const name of fs.readdirSync(dir)) {
    if (SKIP_DIR.has(name)) continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, acc);
    else if (/\.tsx?$/.test(name) && !name.endsWith('.d.ts')) acc.push(full);
  }
  return acc;
}

function calleeName(expr) {
  if (!expr) return '';
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
  return '';
}

function inTypePosition(node) {
  let current = node.parent;
  while (current) {
    if (ts.isTypeNode(current)) return true;
    if (ts.isImportDeclaration(current) || ts.isExportDeclaration(current)) return true;
    current = current.parent;
  }
  return false;
}

function isIconsTitle(attr) {
  const open = attr.parent;
  if (!open) return false;
  const tag = open.tagName;
  return Boolean(tag && ts.isIdentifier(tag) && tag.text === 'Icons');
}

function displayKind(node) {
  let current = node.parent;
  while (current) {
    if (ts.isJsxAttribute(current)) {
      const name = current.name.getText();
      if (name === 'title' && isIconsTitle(current)) return null;
      if (name === 'title' || name === 'aria-label' || name === 'alt' || name === 'placeholder') {
        return 'attr';
      }
      return null;
    }
    if (ts.isJsxElement(current) || ts.isJsxFragment(current) || ts.isJsxSelfClosingElement(current)) {
      return 'jsx';
    }
    if (ts.isCallExpression(current) || ts.isFunctionLike(current)) return null;
    if (
      ts.isJsxExpression(current) ||
      ts.isConditionalExpression(current) ||
      ts.isParenthesizedExpression(current) ||
      ts.isAsExpression(current) ||
      ts.isNonNullExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isTypeAssertionExpression(current)
    ) {
      current = current.parent;
      continue;
    }
    if (ts.isBinaryExpression(current)) {
      const kind = current.operatorToken.kind;
      const allowed = new Set([
        ts.SyntaxKind.AmpersandAmpersandToken,
        ts.SyntaxKind.BarBarToken,
        ts.SyntaxKind.QuestionQuestionToken,
        ts.SyntaxKind.PlusToken,
      ]);
      if (!allowed.has(kind)) return null;
      current = current.parent;
      continue;
    }
    return null;
  }
  return null;
}

function enclosingWrapCall(node) {
  let current = node.parent;
  while (current) {
    if (ts.isCallExpression(current)) {
      const name = calleeName(current.expression);
      if (WRAP_CALLS.has(name)) return current;
      return null;
    }
    if (ts.isFunctionLike(current) || ts.isJsxElement(current) || ts.isJsxFragment(current)) {
      return null;
    }
    current = current.parent;
  }
  return null;
}

function alreadyTranslated(node) {
  const parent = node.parent;
  return Boolean(
    parent &&
      ts.isCallExpression(parent) &&
      calleeName(parent.expression) === 't' &&
      parent.arguments[0] === node
  );
}

function findHook(node) {
  let current = node.parent;
  while (current) {
    if (ts.isCallExpression(current)) {
      const name = calleeName(current.expression);
      if (name === 'useMemo' || name === 'useCallback') return current;
    }
    current = current.parent;
  }
  return null;
}

function asJsxAttrValue(node, expression) {
  const parent = node.parent;
  if (parent && ts.isJsxAttribute(parent) && parent.initializer === node) {
    return `{${expression}}`;
  }
  return expression;
}

function convertTemplate(node, sourceFile) {
  let pattern = node.head.text;
  const vars = [];
  node.templateSpans.forEach((span, index) => {
    pattern += `{{v${index}}}`;
    pattern += span.literal.text;
    vars.push(`v${index}: ${span.expression.getText(sourceFile)}`);
  });
  if (!CYR.test(pattern)) return null;
  if (!vars.length) return `t(${JSON.stringify(pattern)})`;
  return `t(${JSON.stringify(pattern)}, { ${vars.join(', ')} })`;
}

function collect(sourceFile, edits, hooks) {
  function add(node, text) {
    const start = node.getStart(sourceFile);
    const end = node.getEnd();
    if (start < 0 || end <= start) return;
    edits.push({ start, end, text });
    const hook = findHook(node);
    if (hook) hooks.set(hook.getStart(sourceFile), hook);
  }

  function visit(node) {
    if (ts.isJsxText(node)) {
      const raw = node.getText(sourceFile);
      const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
      const core = match ? match[2] : raw.trim();
      if (core && CYR.test(core)) {
        const lead = match ? match[1] : '';
        const trail = match ? match[3] : '';
        add(node, `${lead}{t(${JSON.stringify(core)})}${trail}`);
      }
    } else if (ts.isTemplateExpression(node) && !alreadyTranslated(node) && !inTypePosition(node)) {
      if (displayKind(node) || enclosingWrapCall(node)) {
        const converted = convertTemplate(node, sourceFile);
        if (converted) add(node, asJsxAttrValue(node, converted));
      }
    } else if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      CYR.test(node.text) &&
      !alreadyTranslated(node) &&
      !inTypePosition(node)
    ) {
      if (displayKind(node) || enclosingWrapCall(node)) {
        add(node, asJsxAttrValue(node, `t(${JSON.stringify(node.text)})`));
      }
    } else if (ts.isCallExpression(node)) {
      const name = calleeName(node.expression);
      if ((name === 'alert' || name === 'confirm' || name === 'prompt') && node.arguments[0]) {
        const arg = node.arguments[0];
        const wrapped = ts.isCallExpression(arg) && calleeName(arg.expression) === 't';
        if (!wrapped && ts.isIdentifier(arg)) {
          add(arg, `t(${arg.getText(sourceFile)})`);
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
}

function hookEdits(hooks, sourceFile, edits) {
  for (const hook of hooks.values()) {
    const args = hook.arguments;
    if (args.length >= 2 && ts.isArrayLiteralExpression(args[1])) {
      const array = args[1];
      if (array.getText(sourceFile).includes('getLang(')) continue;
      const insertAt = array.getEnd() - 1;
      const prefix = array.elements.length ? ', getLang()' : 'getLang()';
      edits.push({ start: insertAt, end: insertAt, text: prefix });
    } else if (args.length === 1) {
      edits.push({ start: hook.getEnd() - 1, end: hook.getEnd() - 1, text: ', [getLang()]' });
    }
  }
}

function applyEdits(text, edits) {
  const ordered = [...edits].sort((a, b) => b.start - a.start || b.end - a.end);
  const used = [];
  let result = text;
  for (const edit of ordered) {
    const overlaps = used.some((prev) => edit.start < prev.end && edit.end > prev.start);
    if (overlaps) continue;
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
    used.push(edit);
  }
  return result;
}

function ensureImport(text, needsGetLang) {
  if (text.includes("from '@/app/i18n/t'") || text.includes('from "@/app/i18n/t"')) {
    if (needsGetLang && !text.includes('getLang')) {
      return text.replace(
        /import\s*\{\s*t\s*\}\s*from\s*(['"])@\/app\/i18n\/t\1;/,
        "import { t, getLang } from '@/app/i18n/t';"
      );
    }
    return text;
  }
  const names = needsGetLang ? '{ t, getLang }' : '{ t }';
  const line = `import { t${needsGetLang ? ', getLang' : ''} } from '@/app/i18n/t';\n`.replace(
    '{ t, getLang }',
    names
  );
  const importLine = `import ${names} from '@/app/i18n/t';\n`;
  const directive = text.match(/^(?:\uFEFF)?(['"]use client['"]|['"]use server['"]);?[ \t]*\r?\n/);
  if (directive) {
    const index = directive[0].length;
    return text.slice(0, index) + importLine + text.slice(index);
  }
  return importLine + text;
}

let filesChanged = 0;
let editsCount = 0;

for (const file of walk(ROOT)) {
  const original = fs.readFileSync(file, 'utf8');
  const sourceFile = ts.createSourceFile(file, original, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  const hooks = new Map();
  collect(sourceFile, edits, hooks);
  if (!edits.length && !hooks.size) continue;
  hookEdits(hooks, sourceFile, edits);
  const next = ensureImport(applyEdits(original, edits), hooks.size > 0);
  if (next !== original) {
    fs.writeFileSync(file, next);
    filesChanged += 1;
    editsCount += edits.length;
  }
}

console.log('files', filesChanged, 'edits', editsCount);
