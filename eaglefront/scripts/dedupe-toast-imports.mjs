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

let count = 0;
for (const file of walk(SRC)) {
  if (file.endsWith('transient-message.util.ts')) continue;
  let content = fs.readFileSync(file, 'utf8');
  const orig = content;
  content = content.replace(
    /import \{ createToastErrorSignal \} from '([^']+)';\nimport \{ createToastErrorSignal(?:, createToastSuccessSignal)?(?:, createToastErrorSignal)?[^']*'[^']+';\n/g,
    "import { createToastErrorSignal } from '$1';\n",
  );
  content = content.replace(
    /import \{ createToastSuccessSignal \} from '([^']+)';\nimport \{ createToastSuccessSignal \} from '[^']+';\n/g,
    "import { createToastSuccessSignal } from '$1';\n",
  );
  content = content.replace(
    /import \{ createToastErrorSignal \} from '([^']+)';\nimport \{ createToastSuccessSignal \} from '[^']+';\nimport \{ createToastErrorSignal, createToastSuccessSignal \} from '\1';\n/g,
    "import { createToastErrorSignal, createToastSuccessSignal } from '$1';\n",
  );
  content = content.replace(
    /import \{ createToastSuccessSignal \} from '([^']+)';\nimport \{ createToastErrorSignal \} from '[^']+';\nimport \{ createToastErrorSignal, createToastSuccessSignal \} from '\1';\n/g,
    "import { createToastErrorSignal, createToastSuccessSignal } from '$1';\n",
  );
  if (content !== orig) {
    fs.writeFileSync(file, content);
    count++;
  }
}
console.log('deduped imports:', count);
