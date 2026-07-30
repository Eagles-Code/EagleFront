/**
 * Safe HTML migration: remove inline banners only (preserve control-flow structure).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(__dirname, '../src/app');

function walk(dir, ext, files = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      if (name === 'node_modules') continue;
      walk(full, ext, files);
    } else if (full.endsWith(ext)) {
      files.push(full);
    }
  }
  return files;
}

function migrateHtml(content) {
  let out = content;

  // Remove warn/info/error/ok/success banner div lines only (keep surrounding @if)
  out = out.replace(
    /^\s*<div[^>]*\bbanner[^>]*--(?:warn|info|error|ok|success)[^>]*>[\s\S]*?<\/div>\s*\n/gm,
    '',
  );

  // pos-alert panels -> remove (toast handles feedback)
  out = out.replace(/^\s*@if\s*\(\s*error\(\)\s*\)\s*\{\s*\n\s*<div class="pos-alert[\s\S]*?<\/div>\s*\n\s*\}\s*\n/gm, '');
  out = out.replace(/^\s*@if\s*\(\s*success\(\)\s*\)\s*\{\s*\n\s*<div class="pos-alert[\s\S]*?<\/div>\s*\n\s*\}\s*\n/gm, '');

  // Generic inline error/success paragraphs used as alerts (not control flow)
  out = out.replace(/^\s*@if\s*\(\s*success\(\)\s*\)\s*\{\s*\n\s*<[^>]+>[\s\S]*?\{\{\s*success\(\)\s*\}\}[\s\S]*?<\/[^>]+>\s*\n\s*\}\s*\n/gm, '');
  out = out.replace(/^\s*@if\s*\(\s*error\(\)\s*\)\s*\{\s*\n\s*<p[^>]*>[\s\S]*?\{\{\s*error\(\)\s*\}\}[\s\S]*?<\/p>\s*\n\s*\}\s*\n/gm, '');

  // login-alert
  out = out.replace(/\s*@if\s*\(\s*errorMessage\(\)[^)]*\)\s*\{\s*\n\s*<p class="login-alert"[\s\S]*?<\/p>\s*\n\s*\}\s*\n/g, '\n');

  // notification dropdown inline error
  out = out.replace(/\s*\}\s*@else if\s*\(\s*errorMessage\(\)\s*\)\s*\{[\s\S]*?\}\s*(?= @else)/g, ' }');

  // notifications-center error banner block
  out = out.replace(/^\s*@if\s*\(\s*error\(\)\s*\)\s*\{\s*\n\s*<div[^>]*banner[\s\S]*?\}\s*\n/gm, '');

  // pos-banner--success
  out = out.replace(/^\s*<div[^>]*pos-banner--success[^>]*>[\s\S]*?<\/div>\s*\n/gm, '');

  // change-password alert
  out = out.replace(/\s*@if\s*\(\s*errorMessage\(\)[^)]*\)\s*\{\s*\n[\s\S]*?\}\s*\n/g, '\n');

  return out;
}

for (const htmlFile of walk(SRC, '.html')) {
  const raw = fs.readFileSync(htmlFile, 'utf8');
  if (!raw.includes('banner') && !raw.includes('login-alert') && !raw.includes('pos-alert') && !raw.includes('errorMessage()')) {
    continue;
  }
  const migrated = migrateHtml(raw);
  if (migrated !== raw) {
    fs.writeFileSync(htmlFile, migrated);
    console.log('HTML', path.relative(SRC, htmlFile));
  }
}

console.log('HTML migration done.');
