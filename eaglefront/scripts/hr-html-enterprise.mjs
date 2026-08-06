import fs from 'fs';
import path from 'path';

function walk(dir, files = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, files);
    else if (e.name.endsWith('.component.html')) files.push(p);
  }
  return files;
}

const root = path.join('src/app/features/hr');
let updated = 0;

for (const file of walk(root)) {
  let content = fs.readFileSync(file, 'utf8');
  if (content.includes('hr-enterprise-page')) continue;
  const patterns = [
    [/(<div class="em-page")/g, '$1 hr-enterprise-page'],
    [/(<div class="dm-page")/g, '$1 hr-enterprise-page'],
    [/(<div class="lr-page")/g, '$1 hr-enterprise-page'],
    [/(<div class="prm-page")/g, '$1 hr-enterprise-page'],
    [/(<div class="hmp-page")/g, '$1 hr-enterprise-page'],
  ];
  const original = content;
  for (const [pattern, replacement] of patterns) {
    content = content.replace(pattern, replacement);
  }
  if (content !== original) {
    fs.writeFileSync(file, content);
    updated++;
    console.log('Updated:', file);
  }
}
console.log('HTML files updated:', updated);
