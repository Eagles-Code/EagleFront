import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/app');

function walk(dir, files = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      if (name !== 'node_modules') walk(full, files);
    } else if (full.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files;
}

const IMPORT_RE =
  /^import\s*\{([^}]+)\}\s*from\s*('[^']*transient-message\.util');\s*\r?\n/gm;

let count = 0;
for (const file of walk(SRC)) {
  if (file.endsWith('transient-message.util.ts')) continue;
  const content = fs.readFileSync(file, 'utf8');
  const matches = [...content.matchAll(IMPORT_RE)];
  if (matches.length <= 1) continue;

  const names = new Set();
  let utilPath = '';
  for (const m of matches) {
    utilPath = m[2];
    for (const part of m[1].split(',')) {
      const name = part.trim();
      if (name) names.add(name);
    }
  }

  let next = content.replace(IMPORT_RE, '');
  const merged = `import { ${[...names].join(', ')} } from ${utilPath};\n`;
  next = merged + next.replace(/^\n+/, '');

  if (next !== content) {
    fs.writeFileSync(file, next);
    count++;
  }
}
console.log('merged duplicate transient imports:', count);
