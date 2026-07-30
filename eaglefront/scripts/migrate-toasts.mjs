/**
 * One-off migration: inline banners -> ToastService
 * Run: node scripts/migrate-toasts.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(__dirname, '../src/app');

function walk(dir, ext, files = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      if (name === 'node_modules') continue;
      walk(full, ext, files);
    } else if (full.endsWith(ext)) {
      files.push(full);
    }
  }
  return files;
}

function relativeToastImport(fromFile) {
  const dir = path.dirname(fromFile);
  const target = path.join(SRC, 'core/ui/toast.service.ts');
  let rel = path.relative(dir, target).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = `./${rel}`;
  return rel.replace(/\.ts$/, '');
}

function relativeToastFeedbackImport(fromFile) {
  const dir = path.dirname(fromFile);
  const target = path.join(SRC, 'core/ui/toast-feedback.util.ts');
  let rel = path.relative(dir, target).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = `./${rel}`;
  return rel.replace(/\.ts$/, '');
}

function migrateHtml(content) {
  let out = content;
  const permissionHints = [];

  out = out.replace(
    /@if\s*\(\s*!(\w+\(\))\s*\)\s*\{\s*\n\s*<div[^>]*banner[^>]*--(?:warn|info)[^>]*>[\s\S]*?\}\s*@\s*else\s*\{/g,
    (match, permCall) => {
      const keyMatch = match.match(/\{\{\s*'([^']+)'\s*\|\s*translate\s*\}\}/);
      if (keyMatch) {
        permissionHints.push({ perm: permCall, key: keyMatch[1], negated: true });
      }
      return `@if (${permCall}) {`;
    },
  );

  out = out.replace(
    /@if\s*\(\s*!(\w+\(\))\s*\)\s*\{\s*\n\s*<div[^>]*banner[^>]*--(?:warn|info)[^>]*>[\s\S]*?\}\s*\n/g,
    (match, permCall) => {
      const keyMatch = match.match(/\{\{\s*'([^']+)'\s*\|\s*translate\s*\}\}/);
      if (keyMatch) {
        permissionHints.push({ perm: permCall, key: keyMatch[1], negated: true });
      }
      return '';
    },
  );

  out = out.replace(
    /@if\s*\((\w+\(\))\)\s*\{\s*\n\s*<div[^>]*banner[^>]*--(?:warn|info)[^>]*>[\s\S]*?\}\s*\n/g,
    (match, permCall) => {
      const keyMatch = match.match(/\{\{\s*'([^']+)'\s*\|\s*translate\s*\}\}/);
      if (keyMatch) {
        permissionHints.push({ perm: permCall, key: keyMatch[1], negated: false });
      }
      return '';
    },
  );

  out = out.replace(
    /@if\s*\(\s*error\(\)\s*\)\s*\{[\s\S]*?banner[\s\S]*?--error[\s\S]*?\}\s*\n/g,
    '',
  );

  out = out.replace(
    /@if\s*\(\s*success\(\)\s*\)\s*\{[\s\S]*?banner[\s\S]*?\}\s*\n/g,
    '',
  );

  out = out.replace(/@if\s*\(\s*errorMessage\(\)[^)]*\)\s*\{[\s\S]*?\}\s*\n/g, '');

  out = out.replace(
    /\s*<div[^>]*banner[^>]*--(?:error|ok|success|warn|info)[^>]*>[\s\S]*?<\/div>\s*\n/g,
    '',
  );

  out = out.replace(/\s*<div[^>]*pos-banner--success[^>]*>[\s\S]*?<\/div>\s*\n/g, '');

  return { content: out, permissionHints };
}

function ensureImport(content, importLine) {
  const symbol = importLine.match(/import \{ ([^}]+) \}/)?.[1]?.split(',')[0]?.trim();
  if (symbol && content.includes(symbol) && content.includes(importLine.split("'")[1]?.split("'")[0] ?? '___')) {
    return content;
  }
  if (content.includes(importLine.trim())) return content;
  const m = content.match(/^import .+ from '@angular\/core';\n/m);
  if (m) {
    const idx = content.indexOf(m[0]) + m[0].length;
    return content.slice(0, idx) + importLine + content.slice(idx);
  }
  return importLine + content;
}

function addInjectToAngularCore(content) {
  const m = content.match(/import\s*\{([^}]+)\}\s*from\s*'@angular\/core'/);
  if (!m) return content;
  if (m[1].includes('inject')) return content;
  return content.replace(m[0], `import { ${m[1].trim()}, inject } from '@angular/core'`);
}

function addEffectToAngularCore(content) {
  const m = content.match(/import\s*\{([^}]+)\}\s*from\s*'@angular\/core'/);
  if (!m) return content;
  if (m[1].includes('effect')) return content;
  return content.replace(m[0], `import { ${m[1].trim()}, effect } from '@angular/core'`);
}

function migrateTs(content, filePath, permissionHints) {
  let out = content;
  const usesErrorSet = /\bthis\.error\.set\(/.test(out);
  const usesSuccessSet = /\bthis\.success\.set\(/.test(out);
  const usesErrorMessageSet = /\bthis\.errorMessage\.set\(/.test(out);

  if (!usesErrorSet && !usesSuccessSet && !usesErrorMessageSet && permissionHints.length === 0) {
    return out;
  }

  const toastImport = relativeToastImport(filePath);
  out = ensureImport(out, `import { ToastService } from '${toastImport}';\n`);

  if (permissionHints.length > 0) {
    const feedbackImport = relativeToastFeedbackImport(filePath);
    out = ensureImport(out, `import { toastPermissionWarning } from '${feedbackImport}';\n`);
    out = addEffectToAngularCore(out);
  }

  out = addInjectToAngularCore(out);

  if (!/\btoast\s*=\s*inject\(ToastService\)/.test(out)) {
    const classMatch = out.match(/export class \w+[^{]+\{/);
    if (classMatch) {
      const insertAt = out.indexOf(classMatch[0]) + classMatch[0].length;
      out =
        out.slice(0, insertAt) +
        '\n  private readonly toast = inject(ToastService);' +
        out.slice(insertAt);
    }
  }

  out = out.replace(/\bthis\.error\.set\(/g, 'this.toast.error(');
  out = out.replace(/\bthis\.success\.set\(/g, 'this.toast.success(');
  out = out.replace(/\bthis\.errorMessage\.set\(/g, 'this.toast.error(');

  out = out.replace(/^\s*this\.toast\.(?:error|success)\(null\);\s*\n/gm, '');

  out = out.replace(/^\s*protected readonly error = signal<string \| null>\(null\);\s*\n/gm, '');
  out = out.replace(/^\s*protected readonly errorMessage = signal<string \| null>\(null\);\s*\n/gm, '');
  out = out.replace(/^\s*protected readonly success = createTransientMessageSignal\(\);\s*\n/gm, '');
  out = out.replace(/^\s*protected readonly success = signal<string \| null>\(null\);\s*\n/gm, '');
  out = out.replace(/^\s*import \{ createTransientMessageSignal \} from '[^']+';\s*\n/gm, '');

  if (permissionHints.length > 0 && !out.includes('toastPermissionWarning(this.toast')) {
    const slug = path.basename(filePath, '.component.ts').replace(/\W+/g, '-');
    const effectLines = permissionHints
      .map((h, i) => {
        const id = `${slug}-perm-${i}`;
        const cond = h.negated ? `!this.${h.perm}` : `this.${h.perm}`;
        return `      if (${cond}) {\n        toastPermissionWarning(this.toast, this.i18n.translate('${h.key}'), '${id}');\n      }`;
      })
      .join('\n');

    if (!/\bi18n\s*=\s*inject\(I18nService\)/.test(out)) {
      let i18nRel = path
        .relative(path.dirname(filePath), path.join(SRC, 'core/i18n/i18n.service.ts'))
        .replace(/\\/g, '/')
        .replace(/\.ts$/, '');
      if (!i18nRel.startsWith('.')) i18nRel = `./${i18nRel}`;
      out = ensureImport(out, `import { I18nService } from '${i18nRel}';\n`);
      const classMatch = out.match(/export class \w+[^{]+\{/);
      if (classMatch && !/\bi18n\s*=\s*inject\(I18nService\)/.test(out)) {
        const insertAt = out.indexOf(classMatch[0]) + classMatch[0].length;
        out =
          out.slice(0, insertAt) +
          '\n  private readonly i18n = inject(I18nService);' +
          out.slice(insertAt);
      }
    }

    const effectBlock = `\n    effect(() => {\n${effectLines}\n    });\n`;

    if (out.includes('constructor() {')) {
      out = out.replace(/constructor\(\)\s*\{/, `constructor() {${effectBlock}`);
    } else {
      const classMatch = out.match(/export class \w+[^{]+\{/);
      if (classMatch) {
        const insertAt = out.indexOf(classMatch[0]) + classMatch[0].length;
        out = out.slice(0, insertAt) + `\n  constructor() {${effectBlock}  }\n` + out.slice(insertAt);
      }
    }
  }

  return out;
}

const htmlFiles = walk(SRC, '.html');
const tsByHtml = new Map();

for (const htmlFile of htmlFiles) {
  const raw = fs.readFileSync(htmlFile, 'utf8');
  if (!raw.includes('banner') && !raw.includes('login-alert') && !raw.includes('errorMessage()')) continue;
  const { content, permissionHints } = migrateHtml(raw);
  if (content !== raw) {
    fs.writeFileSync(htmlFile, content);
    console.log('HTML', path.relative(SRC, htmlFile));
  }
  const tsFile = htmlFile.replace(/\.html$/, '.ts');
  if (fs.existsSync(tsFile)) {
    const prev = tsByHtml.get(tsFile) ?? [];
    tsByHtml.set(tsFile, [...prev, ...permissionHints]);
  }
}

for (const tsFile of walk(SRC, '.ts')) {
  const raw = fs.readFileSync(tsFile, 'utf8');
  const hints = tsByHtml.get(tsFile) ?? [];
  const migrated = migrateTs(raw, tsFile, hints);
  if (migrated !== raw) {
    fs.writeFileSync(tsFile, migrated);
    console.log('TS  ', path.relative(SRC, tsFile));
  }
}

console.log('Done.');
