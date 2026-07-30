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
  let content = fs.readFileSync(file, 'utf8');
  const orig = content;

  content = content.replace(
    /import \{\nimport \{ createToastErrorSignal \} from '([^']+)';\n(?:import \{ createToastSuccessSignal \} from '[^']+';\n)?  /g,
    "import { createToastErrorSignal } from '$1';\nimport {\n  ",
  );
  content = content.replace(
    /import \{\nimport \{ createToastSuccessSignal \} from '([^']+)';\n  /g,
    "import { createToastSuccessSignal } from '$1';\nimport {\n  ",
  );

  content = content.replace(
    /import \{ Component,\nimport \{ createToastErrorSignal \} from '([^']+)';\n(?:import \{ createToastSuccessSignal \} from '[^']+';\n)?  /g,
    "import { createToastErrorSignal } from '$1';\nimport { Component,\n  ",
  );
  content = content.replace(
    /import \{ Component,\nimport \{ createToastSuccessSignal \} from '([^']+)';\n  /g,
    "import { createToastSuccessSignal } from '$1';\nimport { Component,\n  ",
  );

  content = content.replace(
    /import \{ ChangeDetectionStrategy,\nimport \{ createToastErrorSignal \} from '([^']+)';\n(?:import \{ createToastSuccessSignal \} from '[^']+';\n)?  Component,/g,
    "import { createToastErrorSignal } from '$1';\nimport { ChangeDetectionStrategy,\n  Component,",
  );

  if (content !== orig) {
    fs.writeFileSync(file, content);
    count++;
  }
}
console.log('fixed component imports:', count);
