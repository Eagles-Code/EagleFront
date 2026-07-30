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

  // Remove banner div lines only — keep @if/@else structure intact
  content = content.replace(/^\s*<div[^>]*\bbanner[^>]*>[\s\S]*?<\/div>\s*\r?\n/gm, '');

  // Remove login-alert and pos-alert panels
  content = content.replace(/\s*@if\s*\(\s*errorMessage\(\)[^)]*\)\s*\{\s*\n\s*<p class="login-alert"[\s\S]*?<\/p>\s*\n\s*\}\s*\n/g, '\n');
  content = content.replace(/^\s*@if\s*\(\s*error\(\)\s*\)\s*\{\s*\n\s*<div class="pos-alert[\s\S]*?<\/div>\s*\n\s*\}\s*\n/gm, '');
  content = content.replace(/^\s*@if\s*\(\s*success\(\)\s*\)\s*\{\s*\n\s*<div class="pos-alert[\s\S]*?<\/div>\s*\n\s*\}\s*\n/gm, '');
  content = content.replace(/^\s*<div[^>]*pos-banner--success[^>]*>[\s\S]*?<\/div>\s*\r?\n/gm, '');

  // Remove @if error/success blocks that only wrapped a banner div
  content = content.replace(
    /^\s*@if\s*\(\s*error\(\)\s*\)\s*\{\s*\r?\n\s*\}\s*\r?\n/gm,
    '',
  );
  content = content.replace(
    /^\s*@if\s*\(\s*success\(\)\s*\)\s*\{\s*\r?\n\s*\}\s*\r?\n/gm,
    '',
  );

  // Notification dropdown inline error branch
  content = content.replace(/\s*\}\s*@else if\s*\(\s*errorMessage\(\)\s*\)\s*\{[\s\S]*?\}\s*(?=\s*@else)/g, ' }');

  if (content !== orig) {
    fs.writeFileSync(file, content);
    count++;
  }
}
console.log('minimal html migration:', count);
