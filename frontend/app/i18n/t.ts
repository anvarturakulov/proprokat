import rawCatalog from './dictionaries/catalog.json';
import { getLang, type Lang } from './language';

type Phrase = { uz: string; ru: string };

export const catalog = rawCatalog as Record<string, Phrase>;

type Vars = Record<string, unknown>;

let reverseLang: Lang | null = null;
let reverse = new Map<string, string>();

function ensureReverse(lang: Lang): void {
  if (reverseLang === lang) return;
  reverse = new Map();
  for (const [source, entry] of Object.entries(catalog) as [string, Phrase][]) {
    const value = entry[lang];
    if (value && value !== source && !reverse.has(value)) {
      reverse.set(value, source);
    }
  }
  reverseLang = lang;
}

function applyVars(text: string, vars?: Vars): string {
  if (!vars) return text;
  let result = text;
  for (const [name, value] of Object.entries(vars)) {
    result = result.split(`{{${name}}}`).join(value == null ? '' : String(value));
  }
  return result;
}

/** Translate a UI string. The key is the original phrase already in the code. */
export function t(key: string, vars?: Vars): string {
  if (key == null) return '';
  const source = String(key);
  const lang = getLang();
  ensureReverse(lang);

  if (!catalog[source] && reverse.has(source)) {
    return applyVars(source, vars);
  }

  const entry = catalog[source];
  const text = entry?.[lang] || source;
  return applyVars(text, vars);
}

export { getLang };
