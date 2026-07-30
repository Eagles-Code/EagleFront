import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/app');

function walk(dir, files = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      if (name !== 'node_modules') walk(full, files);
    } else if (full.endsWith('.html')) {
      files.push(full);
    }
  }
  return files;
}

let count = 0;
for (const file of walk(SRC)) {
  let content = fs.readFileSync(file, 'utf8');
  const opens = (content.match(/\{/g) ?? []).length;
  const closes = (content.match(/\}/g) ?? []).length;
  if (closes <= opens) continue;

  let fixed = content;
  while ((fixed.match(/\}/g) ?? []).length > (fixed.match(/\{/g) ?? []).length) {
    const next = fixed.replace(/\n(\s*)\}(\s*\n\s*<\/div>\s*)$/, '$2');
    if (next === fixed) break;
    fixed = next;
  }

  if (fixed !== content) {
    fs.writeFileSync(file, fixed);
    count++;
  }
}
console.log('fixed extra braces:', count);
