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

function hasLeafInBlock(block, leaf) {
  if (!block) return false;
  const re = new RegExp(`(?:^|[,{\\n\\r])\\s*${leaf}\\s*:\\s*['\`]`, 'm');
  return re.test(block);
}

function keyExists(ar, key) {
  const parts = key.split('.');
  const ns = parts[0];
  const rest = parts.slice(1);
  const leaf = rest[rest.length - 1];
  let arCur = extractBlock(ar, ns);
  if (!arCur) return { ok: false, step: 'no ns block' };
  for (const part of rest) {
    if (!hasLeafInBlock(arCur, part)) return { ok: false, step: `missing ${part}`, block: arCur.slice(0, 200) };
    if (part === leaf) return { ok: true };
    arCur = extractBlock(arCur, part) ?? '';
  }
  return { ok: false, step: 'fallthrough' };
}

const ui = fs.readFileSync(UI_PATH, 'utf8');
const arStart = ui.indexOf('export const AR_MESSAGES');
const enStart = ui.indexOf('export const EN_MESSAGES');
const ar = ui.slice(arStart, enStart);

const shellBlock = extractBlock(ar, 'shell');
console.log('shell len', shellBlock?.length);
console.log('has nav', hasLeafInBlock(shellBlock, 'nav'));
console.log('has toolbar', hasLeafInBlock(shellBlock, 'toolbar'));
