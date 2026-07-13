import fs from 'fs';
import path from 'path';

const UI_PATH = 'src/app/core/i18n/messages/ui.messages.ts';
const EXTRA_PATHS = [
  'src/app/core/i18n/messages/accounting-reports.messages.ts',
  'src/app/core/i18n/messages/audit-log.messages.ts',
  'src/app/core/i18n/messages/fixed-assets.messages.ts',
  'src/app/core/i18n/messages/print-export.messages.ts',
  'src/app/core/i18n/messages/app-table.messages.ts',
];

const KEY_LIKE = /'([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z][a-zA-Z0-9]+)+)'/g;

function extractBlock(source, ns) {
  const marker = `${ns}: {`;
  const start = source.indexOf(marker);
  if (start < 0) return null;
  let i = source.indexOf('{', start);
  let depth = 0;
  let inStr = false;
  let strChar = '';
  let escape = false;
  for (; i < source.length; i++) {
    const ch = source[i];
    if (inStr) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === strChar) inStr = false;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inStr = true;
      strChar = ch;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}

function hasLeafInBlock(block, leaf) {
  if (!block) return false;
  const re = new RegExp(`(?:^|[,{\\n\\r])\\s*${leaf}\\s*:\\s*['\`]`, 'm');
  return re.test(block);
}

function buildSources() {
  const ui = fs.readFileSync(UI_PATH, 'utf8');
  const arStart = ui.indexOf('export const AR_MESSAGES');
  const enStart = ui.indexOf('export const EN_MESSAGES');
  let arUi = ui.slice(arStart, enStart);
  let enUi = ui.slice(enStart);
  let arExtra = '';
  let enExtra = '';
  for (const f of EXTRA_PATHS) {
    if (!fs.existsSync(f)) continue;
    const c = fs.readFileSync(f, 'utf8');
    const a = c.indexOf('export const AR_');
    const e = c.indexOf('export const EN_');
    if (a >= 0 && e > a) arExtra += c.slice(a, e);
    if (e >= 0) enExtra += c.slice(e);
  }
  return { ar: arUi + arExtra, en: enUi + enExtra };
}

function keyExists(sources, key) {
  const parts = key.split('.');
  const ns = parts[0];
  const rest = parts.slice(1);
  const leaf = rest[rest.length - 1];
  let arCur = extractBlock(sources.ar, ns);
  let enCur = extractBlock(sources.en, ns);
  if (!arCur || !enCur) return false;
  for (const part of rest) {
    if (!hasLeafInBlock(arCur, part) || !hasLeafInBlock(enCur, part)) return false;
    if (part === leaf) return true;
    arCur = extractBlock(arCur, part) ?? '';
    enCur = extractBlock(enCur, part) ?? '';
  }
  return false;
}

const used = new Set();
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (/\.(html|ts)$/.test(ent.name) && !p.includes('.messages.ts')) {
      const text = fs.readFileSync(p, 'utf8');
      KEY_LIKE.lastIndex = 0;
      let m;
      while ((m = KEY_LIKE.exec(text))) {
        const k = m[1];
        if (k.includes('.') && !k.startsWith('forms.validation') && !k.includes('/')) used.add(k);
      }
    }
  }
}
walk('src/app');

const sources = buildSources();
const missing = [...used].filter((k) => !keyExists(sources, k)).sort();
console.log(`Used: ${used.size}, Missing: ${missing.length}`);
for (const k of missing) console.log(k);
