/**
 * Migrates hardcoded `| number:'1.2-2'` money formatting to currency pipes.
 * Run: node scripts/migrate-currency-pipes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(__dirname, '../src/app');

const DECIMAL_ONLY_FILES = new Set([
  'features/projects/evm-dashboard/evm-dashboard.component.html',
  'features/manufacturing/reordering-rule-management/reordering-rule-management.component.html',
  'features/purchases/goods-receipts/goods-receipt-management/goods-receipt-management.component.html',
  'features/sales/sales-representatives/sales-representative-management/sales-representative-management.component.html',
  'features/purchases/rfqs/rfq-detail/rfq-detail.component.html',
  'features/purchases/purchase-requests/purchase-request-detail/purchase-request-detail.component.html',
  'features/sales/sales-quotations/sales-quotation-detail/sales-quotation-detail.component.html',
  'features/maintenance/work-order-lifecycle-panel/work-order-lifecycle-panel.component.html',
  'features/journal-entries/add-edit-journal-entry/add-edit-journal-entry.component.html',
  'features/journal-entries/journal-entry-management/journal-entry-management.component.html',
  'features/manufacturing/variance-report/variance-report.component.html',
]);

const MONEY_FILE_PREFIXES = [
  'features/maintenance/',
  'features/inventory/maintenance-inventory-history/',
  'features/sales/sales-pos/',
  'features/sales/sales-pos-shifts-management/',
  'features/purchases/purchase-orders/add-edit-purchase-order/',
  'features/purchases/purchase-invoices/add-edit-purchase-invoice/',
  'features/sales/sales-invoices/add-edit-sales-invoice/',
  'features/sales/sales-quotations/add-edit-sales-quotation/',
  'features/sales/sales-returns/add-edit-sales-return/',
];

const PIPE_IMPORTS = {
  currencyAmount: 'CurrencyAmountPipe',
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

function relFromSrc(abs) {
  return path.relative(SRC, abs).replace(/\\/g, '/');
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

function migrateHtml(file) {
  const rel = relFromSrc(file);
  let content = fs.readFileSync(file, 'utf8');
  const original = content;
  const pipesUsed = new Set();

  content = content.replace(
    /\{\{\s*([^}|]+?)\s*\|\s*number:\s*'1\.2-2'\s*\}\}\s*\{\{\s*([^}]+?)\s*\}\}/g,
    (_, amount, currency) => {
      pipesUsed.add('currencyAmount');
      return `{{ ${amount.trim()} | currencyAmount:${currency.trim()} }}`;
    },
  );

  content = content.replace(
    /\{\{\s*([^}|]+?)\s*\|\s*number:'1\.2-2'\s*\}\}\s*\{\{\s*([^}]+?)\s*\}\}/g,
    (_, amount, currency) => {
      pipesUsed.add('currencyAmount');
      return `{{ ${amount.trim()} | currencyAmount:${currency.trim()} }}`;
    },
  );

  if (DECIMAL_ONLY_FILES.has(rel)) {
    content = content.replace(/\|\s*number:\s*'1\.2-2'/g, () => {
      pipesUsed.add('decimalFormat');
      return '| decimalFormat';
    });
    content = content.replace(/\|\s*number:'1\.2-2'/g, () => {
      pipesUsed.add('decimalFormat');
      return '| decimalFormat';
    });
  } else if (MONEY_FILE_PREFIXES.some((p) => rel.startsWith(p))) {
    content = content.replace(/\|\s*number:\s*'1\.2-2'/g, () => {
      pipesUsed.add('currencyAmount');
      return '| currencyAmount';
    });
    content = content.replace(/\|\s*number:'1\.2-2'/g, () => {
      pipesUsed.add('currencyAmount');
      return '| currencyAmount';
    });
  }

  if (content === original) return null;

  fs.writeFileSync(file, content);
  const tsPath = file.replace(/\.html$/, '.ts');
  for (const pipe of pipesUsed) {
    ensurePipeImport(tsPath, pipe);
  }
  return rel;
}

const changed = [];
for (const file of walk(SRC)) {
  const rel = migrateHtml(file);
  if (rel) changed.push(rel);
}

console.log(`Updated ${changed.length} templates:`);
for (const rel of changed.sort()) console.log(`  ${rel}`);
