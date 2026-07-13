import fs from 'node:fs';

const file = 'src/app/core/i18n/messages/ui.messages.ts';
let s = fs.readFileSync(file, 'utf8');

if (!s.includes("from './app-table.messages'")) {
  s = s.replace(
    "import { AR_PRINT_EXPORT_MESSAGES, EN_PRINT_EXPORT_MESSAGES } from './print-export.messages';",
    "import { AR_PRINT_EXPORT_MESSAGES, EN_PRINT_EXPORT_MESSAGES } from './print-export.messages';\nimport { AR_APP_TABLE_MESSAGES, EN_APP_TABLE_MESSAGES } from './app-table.messages';",
  );
}

function insertAfterPrintExport(source, locale) {
  const marker = `  ...${locale}_PRINT_EXPORT_MESSAGES,`;
  const insert = `  ...${locale}_APP_TABLE_MESSAGES,`;
  const idx = source.indexOf(marker);
  if (idx === -1) {
    throw new Error(`Missing ${marker}`);
  }
  const afterMarker = idx + marker.length;
  const lineEnd = source.includes('\r\n', afterMarker) ? '\r\n' : '\n';
  const next = source.slice(afterMarker, afterMarker + lineEnd.length);
  if (next !== lineEnd) {
    throw new Error(`Unexpected content after ${marker}`);
  }
  const rest = source.slice(afterMarker + lineEnd.length);
  if (rest.startsWith(insert + lineEnd) || rest.startsWith('  journalEntryShared:')) {
    if (rest.startsWith(insert + lineEnd)) {
      return source;
    }
  }
  return source.slice(0, afterMarker) + lineEnd + insert + lineEnd + source.slice(afterMarker + lineEnd.length);
}

if (!s.includes('...AR_APP_TABLE_MESSAGES')) {
  s = insertAfterPrintExport(s, 'AR');
}

if (!s.includes('...EN_APP_TABLE_MESSAGES')) {
  s = insertAfterPrintExport(s, 'EN');
}

fs.writeFileSync(file, s);

const verify = fs.readFileSync(file, 'utf8');
if (!verify.includes('...AR_APP_TABLE_MESSAGES') || !verify.includes('...EN_APP_TABLE_MESSAGES')) {
  console.error('Patch failed: spreads missing');
  process.exit(1);
}

console.log('app-table i18n patched successfully');
