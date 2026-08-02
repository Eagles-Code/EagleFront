import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'node_modules/@material-symbols/font-400/material-symbols-outlined.woff2');
const targetDir = join(root, 'public/fonts');
const target = join(targetDir, 'material-symbols-outlined.woff2');

mkdirSync(targetDir, { recursive: true });
cpSync(source, target);
