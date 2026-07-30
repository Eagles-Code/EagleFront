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

function clean(content) {
  let next = content;

  // Remove inline error/success/warn/info banner blocks (single-line or multi-line).
  next = next.replace(
    /\s*@if\s*\([^)]+\)\s*\{\s*<div[^>]*banner[^>]*>[\s\S]*?<\/div>\s*\}\s*\r?\n/g,
    '\n',
  );
  next = next.replace(
    /\s*@if\s*\(\s*errorMessage\(\)\s*;[^)]*\)\s*\{[^}]*\}\s*\r?\n/g,
    '\n',
  );

  // Permission / hint empty blocks.
  next = next.replace(
    /^\s*@if\s*\(\s*!hasViewPermission\(\)\s*\)\s*\{\s*\}\s*@\s*else\s*\{\s*\r?\n/gm,
    '    @if (hasViewPermission()) {\n',
  );
  next = next.replace(
    /^\s*@if\s*\(\s*!hasPermission\(\)\s*\)\s*\{\s*\}\s*@\s*else\s*\{\s*\r?\n/gm,
    '    @if (hasPermission()) {\n',
  );
  next = next.replace(
    /^\s*@if\s*\(\s*!hasEditPermission\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm,
    '',
  );
  next = next.replace(
    /^\s*@if\s*\(\s*!hasCreatePermission\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm,
    '',
  );
  next = next.replace(
    /^\s*@if\s*\(\s*!hasDeletePermission\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm,
    '',
  );
  next = next.replace(
    /^\s*@if\s*\(\s*!hasApprovePermission\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm,
    '',
  );
  next = next.replace(
    /^\s*@if\s*\(\s*tabsDisabledHint\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm,
    '',
  );
  next = next.replace(
    /^\s*@if\s*\(\s*branchRequired\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm,
    '',
  );

  // Empty error/success @if blocks left after banner strip.
  next = next.replace(/^\s*@if\s*\(\s*error\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm, '');
  next = next.replace(/^\s*@if\s*\(\s*success\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm, '');
  next = next.replace(/^\s*@if\s*\(\s*message\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm, '');
  next = next.replace(/^\s*@if\s*\(\s*successMessage\(\)\s*\)\s*\{\s*\}\s*\r?\n/gm, '');

  // Login alert pattern.
  next = next.replace(/\s*@if\s*\(\s*loginError\(\)\s*\)\s*\{[^}]*\}\s*\r?\n/g, '\n');

  return next;
}

let count = 0;
for (const file of walk(SRC)) {
  const orig = fs.readFileSync(file, 'utf8');
  const content = clean(orig);
  if (content !== orig) {
    fs.writeFileSync(file, content);
    count++;
  }
}
console.log('cleaned html files:', count);
