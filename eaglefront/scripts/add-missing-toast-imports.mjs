import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/app');
const UTIL = path.join(SRC, 'core/ui/transient-message.util.ts');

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

function relImport(from, to) {
  let r = path.relative(path.dirname(from), to).replace(/\\/g, '/');
  if (!r.startsWith('.')) r = `./${r}`;
  return r.replace(/\.ts$/, '');
}

let count = 0;
for (const file of walk(SRC)) {
  let content = fs.readFileSync(file, 'utf8');
  const needsError = /createToastErrorSignal\s*\(/.test(content);
  const needsSuccess = /createToastSuccessSignal\s*\(/.test(content);
  const needsTransient = /createTransientMessageSignal\s*\(/.test(content);
  if (!needsError && !needsSuccess && !needsTransient) continue;

  const utilPath = relImport(file, UTIL);
  let changed = false;

  if (needsError && !content.includes("import { createToastErrorSignal }")) {
    content = `import { createToastErrorSignal } from '${utilPath}';\n${content}`;
    changed = true;
  }
  if (needsSuccess && !content.includes("import { createToastSuccessSignal }")) {
    content = `import { createToastSuccessSignal } from '${utilPath}';\n${content}`;
    changed = true;
  }
  if (needsTransient && !content.includes('createTransientMessageSignal')) {
    content = `import { createTransientMessageSignal } from '${utilPath}';\n${content}`;
    changed = true;
  } else if (needsTransient && !content.includes("import { createTransientMessageSignal }")) {
    // merge into existing transient import if partial
    content = content.replace(
      /import \{([^}]*)\} from '([^']*transient-message\.util)'/,
      (m, names, p) => {
        if (names.includes('createTransientMessageSignal')) return m;
        return `import {${names.trim()}, createTransientMessageSignal } from '${p}'`;
      },
    );
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(file, content);
    count++;
  }
}
console.log('added imports:', count);
