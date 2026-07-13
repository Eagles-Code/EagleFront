import { existsSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const outDir = join(process.cwd(), 'dist', 'eaglefront', 'browser');
const csrIndex = join(outDir, 'index.csr.html');
const index = join(outDir, 'index.html');

if (!existsSync(outDir)) {
  console.error('Vercel build output not found. Run: npm run build:vercel');
  process.exit(1);
}

if (existsSync(index)) {
  console.log('index.html already present for Vercel.');
} else if (existsSync(csrIndex)) {
  renameSync(csrIndex, index);
  console.log('Renamed index.csr.html -> index.html for Vercel.');
} else {
  console.error('No index.html or index.csr.html in:', outDir);
  console.error('Contents:', readdirSync(outDir).join(', '));
  process.exit(1);
}

console.log('Vercel static output ready:', outDir);
