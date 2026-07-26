import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const utilPath = path.join(__dirname, '../src/app/features/reports/report-table.util.ts');
const outPath = path.join(__dirname, '../src/app/core/i18n/messages/operational-reports-table.messages.ts');
const src = fs.readFileSync(utilPath, 'utf8');

function extractBlock(name, until) {
  const marker = `const ${name}:`;
  const start = src.indexOf(marker);
  if (start < 0) throw new Error(`missing ${name}`);
  const end = until ? src.indexOf(until, start) : src.length;
  const slice = src.slice(start, end > start ? end : src.length);
  const entries = [
    ...slice.matchAll(/(\w+):\s*\{\s*ar:\s*'((?:\\'|[^'])*)',\s*en:\s*'((?:\\'|[^'])*)'\s*\}/g),
  ];
  const ar = {};
  const en = {};
  for (const [, k, a, e] of entries) {
    ar[k] = a.replace(/\\'/g, "'");
    en[k] = e.replace(/\\'/g, "'");
  }
  return { ar, en };
}

function fmt(obj, indent) {
  return Object.entries(obj)
    .map(([k, v]) => `${indent}${k}: ${JSON.stringify(v)}`)
    .join(',\n');
}

const sections = extractBlock('SECTION_LABELS', 'const COLUMN_LABELS');
const columns = extractBlock('COLUMN_LABELS', 'const INSIGHT_VALUE_LABELS');
const insightValues = extractBlock('INSIGHT_VALUE_LABELS', 'function sampleRows');

const content = `/** Operational report table column/section labels (merged into reports.columns / reports.sections). */

export const AR_OPERATIONAL_REPORT_TABLE_MESSAGES = {
  columns: {
${fmt(columns.ar, '    ')}
  },
  sections: {
${fmt(sections.ar, '    ')}
  },
  insightValues: {
${fmt(insightValues.ar, '    ')}
  },
};

export const EN_OPERATIONAL_REPORT_TABLE_MESSAGES = {
  columns: {
${fmt(columns.en, '    ')}
  },
  sections: {
${fmt(sections.en, '    ')}
  },
  insightValues: {
${fmt(insightValues.en, '    ')}
  },
};
`;

fs.writeFileSync(outPath, content);
console.log(`Wrote ${outPath} (${Object.keys(columns.ar).length} columns, ${Object.keys(sections.ar).length} sections, ${Object.keys(insightValues.ar).length} insight values)`);
