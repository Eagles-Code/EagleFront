/**
 * Restore error/success signals for components that use them in templates.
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

function relativeImport(fromFile, toFile) {
  let rel = path.relative(path.dirname(fromFile), toFile).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = `./${rel}`;
  return rel.replace(/\.ts$/, '');
}

function usesInTemplate(html, name) {
  return new RegExp(`\\b${name}\\(\\)`).test(html);
}

for (const htmlFile of walk(SRC, '.html')) {
  const tsFile = htmlFile.replace(/\.html$/, '.ts');
  if (!fs.existsSync(tsFile)) continue;

  const html = fs.readFileSync(htmlFile, 'utf8');
  const needsError = usesInTemplate(html, 'error');
  const needsSuccess = usesInTemplate(html, 'success');
  const needsErrorMessage = usesInTemplate(html, 'errorMessage');
  if (!needsError && !needsSuccess && !needsErrorMessage) continue;

  let ts = fs.readFileSync(tsFile, 'utf8');
  let changed = false;

  const utilImport = relativeImport(tsFile, path.join(SRC, 'core/ui/transient-message.util.ts'));

  if (needsError && !/\berror\s*=\s*createToastErrorSignal/.test(ts) && !/\berror\s*=\s*signal/.test(ts)) {
    if (!ts.includes('createToastErrorSignal')) {
      ts = ts.replace(
        /^(import .+\n)(?!import)/m,
        `$1import { createToastErrorSignal } from '${utilImport}';\n`,
      );
    }
    const classMatch = ts.match(/export class \w+[^{]+\{/);
    if (classMatch) {
      const insertAt = ts.indexOf(classMatch[0]) + classMatch[0].length;
      ts =
        ts.slice(0, insertAt) +
        '\n  protected readonly error = createToastErrorSignal();' +
        ts.slice(insertAt);
      changed = true;
    }
  }

  if (needsSuccess && !/\bsuccess\s*=\s*createToastSuccessSignal/.test(ts) && !/\bsuccess\s*=\s*signal/.test(ts)) {
    if (!ts.includes('createToastSuccessSignal')) {
      ts = ts.replace(
        /^(import .+\n)(?!import)/m,
        `$1import { createToastSuccessSignal } from '${utilImport}';\n`,
      );
    }
    const classMatch = ts.match(/export class \w+[^{]+\{/);
    if (classMatch) {
      const insertAt = ts.indexOf(classMatch[0]) + classMatch[0].length;
      ts =
        ts.slice(0, insertAt) +
        '\n  protected readonly success = createToastSuccessSignal();' +
        ts.slice(insertAt);
      changed = true;
    }
  }

  if (needsErrorMessage && !/\berrorMessage\s*=\s*createToastErrorSignal/.test(ts) && !/\berrorMessage\s*=\s*signal/.test(ts)) {
    if (!ts.includes('createToastErrorSignal')) {
      ts = ts.replace(
        /^(import .+\n)(?!import)/m,
        `$1import { createToastErrorSignal } from '${utilImport}';\n`,
      );
    }
    const classMatch = ts.match(/export class \w+[^{]+\{/);
    if (classMatch) {
      const insertAt = ts.indexOf(classMatch[0]) + classMatch[0].length;
      ts =
        ts.slice(0, insertAt) +
        '\n  protected readonly errorMessage = createToastErrorSignal();' +
        ts.slice(insertAt);
      changed = true;
    }
  }

  if (needsError) {
    ts = ts.replace(/\bthis\.toast\.error\(/g, 'this.error.set(');
    changed = true;
  }
  if (needsSuccess) {
    ts = ts.replace(/\bthis\.toast\.success\(/g, 'this.success.set(');
    changed = true;
  }
  if (needsErrorMessage) {
    ts = ts.replace(/\bthis\.toast\.error\(/g, 'this.errorMessage.set(');
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(tsFile, ts);
    console.log('TS restore', path.relative(SRC, tsFile));
  }
}

console.log('TS restore done.');
