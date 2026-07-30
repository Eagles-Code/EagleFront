/**
 * Fix migration artifacts in TS files.
 * Run: node scripts/fix-toast-migration.mjs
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

function fixTs(content) {
  let out = content;
  out = out.replace(/signal,, effect/g, 'signal, effect');
  out = out.replace(/,\s*,/g, ',');

  // Remove duplicate private i18n when extending BaseReportComponent
  if (/extends BaseReportComponent/.test(out)) {
    out = out.replace(/\n\s*private readonly i18n = inject\(I18nService\);\s*\n/g, '\n');
    out = out.replace(
      /^import \{ I18nService \} from '[^']+';\s*\n/gm,
      (line, offset) => {
        // keep if used elsewhere - BaseReportComponent already provides i18n
        if (/extends BaseReportComponent/.test(out) && !out.includes('I18nService,')) {
          // still need import if I18nService type used - base has it
        }
        return line;
      },
    );
  }

  // Use protected toast for components that may need it in templates (none should)
  out = out.replace(
    /export class (\w+) extends BaseReportComponent \{\n  private readonly toast = inject\(ToastService\);/g,
    'export class $1 extends BaseReportComponent {\n  protected readonly toast = inject(ToastService);',
  );

  return out;
}

function migrateHtmlSafe(content) {
  let out = content;

  // Only remove complete @if blocks for error/success signals
  out = out.replace(
    /@if\s*\(\s*error\(\)\s*\)\s*\{\s*\n(\s*)<div[^>]*banner[^>]*--error[^>]*[^<]*<\/div>\s*\n\s*\}\s*\n/g,
    '',
  );
  out = out.replace(
    /@if\s*\(\s*success\(\)\s*\)\s*\{\s*\n(\s*)<div[^>]*banner[^>]*(?:--ok|--success)[^>]*[^<]*<\/div>\s*\n\s*\}\s*\n/g,
    '',
  );
  out = out.replace(
    /@if\s*\(\s*errorMessage\(\)[^)]*\)\s*\{\s*\n[\s\S]*?\}\s*\n/g,
    '',
  );

  // Flip permission pattern
  out = out.replace(
    /@if\s*\(\s*!(\w+\(\))\s*\)\s*\{\s*\n\s*<div[^>]*banner[^>]*--(?:warn|info)[^>]*>[\s\S]*?<\/div>\s*\n\s*\}\s*@\s*else\s*\{\s*\n/g,
    '@if ($1) {\n',
  );

  // Remove standalone warn/info/error banners that are single-line divs
  out = out.replace(/^\s*<div[^>]*banner[^>]*--(?:warn|info|error|ok|success)[^>]*>[\s\S]*?<\/div>\s*\n/gm, '');

  // login alert block
  out = out.replace(/\s*@if\s*\(\s*errorMessage\(\)[^)]*\)\s*\{\s*\n\s*<p class="login-alert"[^>]*>[\s\S]*?<\/p>\s*\n\s*\}\s*\n/g, '\n');

  // pos-banner success
  out = out.replace(/^\s*<div[^>]*pos-banner--success[^>]*>[\s\S]*?<\/div>\s*\n/gm, '');

  return out;
}

for (const tsFile of walk(SRC, '.ts')) {
  const raw = fs.readFileSync(tsFile, 'utf8');
  const fixed = fixTs(raw);
  if (fixed !== raw) {
    fs.writeFileSync(tsFile, fixed);
    console.log('fix TS', path.relative(SRC, tsFile));
  }
}

for (const htmlFile of walk(SRC, '.html')) {
  const raw = fs.readFileSync(htmlFile, 'utf8');
  if (!raw.includes('banner') && !raw.includes('login-alert')) continue;
  const migrated = migrateHtmlSafe(raw);
  if (migrated !== raw) {
    fs.writeFileSync(htmlFile, migrated);
    console.log('fix HTML', path.relative(SRC, htmlFile));
  }
}

console.log('Fix done.');
