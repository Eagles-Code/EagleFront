import { copyFileSync, existsSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const outDir = join(process.cwd(), 'dist', 'eaglefront', 'browser');
const csrIndex = join(outDir, 'index.csr.html');
const index = join(outDir, 'index.html');
const webConfigSrc = join(process.cwd(), 'public', 'web.config');
const webConfigDest = join(outDir, 'web.config');

if (!existsSync(outDir)) {
  console.error('IIS build output not found. Run: npm run build:iis');
  process.exit(1);
}

if (existsSync(index)) {
  console.log('index.html already present.');
} else if (existsSync(csrIndex)) {
  renameSync(csrIndex, index);
  console.log('Renamed index.csr.html -> index.html');
} else {
  console.error('No index.html or index.csr.html in:', outDir);
  console.error('Contents:', readdirSync(outDir).join(', '));
  console.error('Use: npm run build:iis  (not npm run build)');
  process.exit(1);
}

if (!existsSync(index)) {
  console.error('Failed to prepare index.html for IIS.');
  process.exit(1);
}

copyFileSync(webConfigSrc, webConfigDest);
console.log('IIS publish folder ready:', outDir);
console.log('Deploy this folder to IIS (must contain index.html and web.config).');
