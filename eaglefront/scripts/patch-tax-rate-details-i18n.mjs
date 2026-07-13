import fs from 'fs';

const path = 'src/app/core/i18n/messages/ui.messages.ts';
let c = fs.readFileSync(path, 'utf8');

if (c.length < 1000) {
  console.error('ui.messages.ts appears empty — restore from git first');
  process.exit(1);
}

function patchTaxBlock(content, startIdx, active, inactive) {
  const endMarker = content.indexOf('fiscalYearManagement:', startIdx);
  if (endMarker < 0) throw new Error('fiscalYearManagement marker not found');
  const block = content.slice(startIdx, endMarker);
  if (block.includes('statusActive:')) {
    return content;
  }
  const patched = block.replace(
    /readOnlyHint: '([^']*)',\r?\n  \},/,
    `readOnlyHint: '$1',\r\n    statusActive: '${active}',\r\n    statusInactive: '${inactive}',\r\n  },`,
  );
  if (patched === block) {
    throw new Error('readOnlyHint anchor not found in taxRateDetails block');
  }
  return content.slice(0, startIdx) + patched + content.slice(endMarker);
}

const arStart = c.indexOf('export const AR_MESSAGES');
const enStart = c.indexOf('export const EN_MESSAGES');
const arTax = c.indexOf('taxRateDetails:', arStart);
const enTax = c.indexOf('taxRateDetails:', enStart);

c = patchTaxBlock(c, arTax, 'نشط', 'غير نشط');
c = patchTaxBlock(c, enTax, 'Active', 'Inactive');

fs.writeFileSync(path, c, 'utf8');
console.log('Patched taxRateDetails.statusActive/statusInactive');
console.log('File size:', fs.statSync(path).size);
