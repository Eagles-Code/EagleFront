import fs from 'fs';

const UI_PATH = 'src/app/core/i18n/messages/ui.messages.ts';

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

const ui = fs.readFileSync(UI_PATH, 'utf8');
const arStart = ui.indexOf('export const AR_MESSAGES');
const enStart = ui.indexOf('export const EN_MESSAGES');
const ar = ui.slice(arStart, enStart);
const block = extractBlock(ar, 'taxRateDetails');
console.log('block length', block?.length);
console.log('has statusActive', /statusActive/.test(block ?? ''));
console.log(block);
