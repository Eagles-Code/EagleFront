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
  const orig = content;
  content = content.replace(/^\s*@if\s*\(\s*error\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm, '');
  content = content.replace(/^\s*@if\s*\(\s*success\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm, '');
  content = content.replace(/^\s*@if\s*\(\s*!hasViewPermission\(\)\s*\)\s*\{\s*\}\s*@\s*else\s*\{\s*\r?\n/gm, '');
  content = content.replace(/^\s*@if\s*\(\s*!hasPermission\(\)\s*\)\s*\{\s*\}\s*@\s*else\s*\{\s*\r?\n/gm, '');
  if (content !== orig) {
    fs.writeFileSync(file, content);
    count++;
  }
}
console.log('cleaned empty blocks:', count);
