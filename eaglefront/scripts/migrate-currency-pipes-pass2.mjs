/**
 * Second pass: remaining `| number:'1.2-2'` → currencyAmountOnly or decimalFormat (qty).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(__dirname, '../src/app');

const QTY_RE = /\.(qty|orderedQty|receivedQty|returnableQty|remainingQty|pendingInvoiceQty|systemQty|countedQty|differenceQty|plannedQty|invoicedQty|remainingToInvoice|totalQty|openingBalance)\b/i;

const PIPE_IMPORTS = {
  currencyAmountOnly: 'CurrencyAmountOnlyPipe',
  decimalFormat: 'DecimalFormatPipe',
};

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.component.html')) out.push(full);
  }
  return out;
}

function relImport(fromTs, symbol) {
  const currencyDir = path.join(SRC, 'core/currency');
  let rel = path.relative(path.dirname(fromTs), currencyDir).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = `./${rel}`;
  return `import { ${symbol} } from '${rel}';\n`;
}

function ensurePipeImport(tsPath, pipeName) {
  if (!fs.existsSync(tsPath)) return;
  let content = fs.readFileSync(tsPath, 'utf8');
  const symbol = PIPE_IMPORTS[pipeName];
  if (content.includes(symbol)) return;

  const importLine = relImport(tsPath, symbol);
  const importMatch = content.match(/^import .+;\n/m);
  if (importMatch) {
    const idx = content.indexOf(importMatch[0]) + importMatch[0].length;
    content = content.slice(0, idx) + importLine + content.slice(idx);
  } else {
    content = importLine + content;
  }

  content = content.replace(/imports:\s*\[([\s\S]*?)\]/, (full, inner) => {
    if (inner.includes(symbol)) return full;
    const trimmed = inner.trimEnd();
    const suffix = trimmed.endsWith(',') || trimmed.length === 0 ? '' : ',';
    return `imports: [${inner}${suffix}\n    ${symbol},\n  ]`;
  });

  fs.writeFileSync(tsPath, content);
}

function migrateFile(file) {
  let content = fs.readFileSync(file, 'utf8');
  if (!content.includes("number: '1.2-2'") && !content.includes("number:'1.2-2'")) {
    return null;
  }

  const original = content;
  const pipesUsed = new Set();

  content = content.replace(
    /(\{\{[\s\S]*?\|\s*)number:\s*'1\.2-2'(\s*\}\})/g,
    (match, prefix, suffix) => {
      const pipe = QTY_RE.test(match) ? 'decimalFormat' : 'currencyAmountOnly';
      pipesUsed.add(pipe);
      return `${prefix}${pipe}${suffix}`;
    },
  );

  content = content.replace(
    /(\{\{[\s\S]*?\|\s*)number:'1\.2-2'(\s*\}\})/g,
    (match, prefix, suffix) => {
      const pipe = QTY_RE.test(match) ? 'decimalFormat' : 'currencyAmountOnly';
      pipesUsed.add(pipe);
      return `${prefix}${pipe}${suffix}`;
    },
  );

  if (content === original) return null;

  fs.writeFileSync(file, content);
  const tsPath = file.replace(/\.html$/, '.ts');
  for (const pipe of pipesUsed) {
    ensurePipeImport(tsPath, pipe);
  }
  return path.relative(SRC, file).replace(/\\/g, '/');
}

const changed = [];
for (const file of walk(SRC)) {
  const rel = migrateFile(file);
  if (rel) changed.push(rel);
}

console.log(`Pass 2 updated ${changed.length} templates`);
