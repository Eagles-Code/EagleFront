import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const files = process.argv.slice(2);
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/app');
const targets = files.length
  ? files
  : [
      'features/hr/attendance-import-review/attendance-import-review.component.html',
      'features/hr/payroll-run-details/payroll-run-details.component.html',
      'features/hr/salary-rules/salary-rules.component.html',
    ];

for (const rel of targets) {
  const file = path.join(SRC, rel);
  let content = fs.readFileSync(file, 'utf8');
  const orig = content;
  content = content.replace(/^\s*<div[^>]*\bbanner[^>]*>[\s\S]*?<\/div>\s*\r?\n/gm, '');
  content = content.replace(/^\s*@if\s*\(\s*error\(\)\s*\)\s*\{\s*\r?\n\s*<div[^>]*>[\s\S]*?<\/div>\s*\r?\n\s*\}\s*\r?\n/gm, '');
  content = content.replace(/^\s*@if\s*\(\s*success\(\)\s*\)\s*\{\s*\r?\n\s*<div[^>]*>[\s\S]*?<\/div>\s*\r?\n\s*\}\s*\r?\n/gm, '');
  if (content !== orig) {
    fs.writeFileSync(file, content);
    console.log('fixed', rel);
  }
}
