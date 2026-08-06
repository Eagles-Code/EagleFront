import fs from 'fs';
import path from 'path';

function walk(dir, files = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && !p.includes('node_modules')) walk(p, files);
    else if (e.name.endsWith('.scss')) files.push(p);
  }
  return files;
}

const roots = [
  path.join('src/app/features/hr'),
  path.join('src/app/features/hr-reports'),
];

const replacements = [
  [/#1a3353\b/gi, 'var(--hr-primary)'],
  [/#1a335a\b/gi, 'var(--hr-primary)'],
  [/#002045\b/gi, 'var(--hr-primary)'],
  [/#181c1e\b/gi, 'var(--hr-on-surface)'],
  [/#43474e\b/gi, 'var(--hr-on-surface-variant)'],
  [/#ba1a1a\b/gi, 'var(--hr-error)'],
  [/#fff\b/gi, 'var(--hr-surface-container-lowest)'],
  [/#ffffff\b/gi, 'var(--hr-surface-container-lowest)'],
  [/#f1f4f6\b/gi, 'var(--hr-surface-container-low)'],
  [/#f7fafc\b/gi, 'var(--hr-surface)'],
  [/#edf2f7\b/gi, 'var(--hr-card-border)'],
  [/#c4c6cf\b/gi, 'var(--hr-outline-variant)'],
  [/#d6e3ff\b/gi, 'var(--hr-primary-fixed)'],
  [/#555f71\b/gi, 'var(--hr-secondary)'],
  [/rgb\(0 32 69 \/ 0\.2\)/g, 'color-mix(in srgb, var(--hr-primary) 20%, transparent)'],
  [/rgb\(0 32 69 \/ 0\.18\)/g, 'var(--hr-shadow-primary)'],
];

let changed = 0;
for (const root of roots) {
  for (const file of walk(root)) {
    if (file.includes('hr-bento-card') || file.includes('_hr-tokens')) continue;
    let content = fs.readFileSync(file, 'utf8');
    const original = content;
    for (const [pattern, replacement] of replacements) {
      content = content.replace(pattern, replacement);
    }
    if (content !== original) {
      fs.writeFileSync(file, content);
      changed++;
      console.log('Updated colors:', file);
    }
  }
}
console.log('Files updated:', changed);
