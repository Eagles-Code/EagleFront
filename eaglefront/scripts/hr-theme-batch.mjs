import fs from 'fs';
import path from 'path';

function walk(dir, files = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, files);
    else if (e.name.endsWith('.component.ts')) files.push(p);
  }
  return files;
}

const hrRoot = path.join('src/app/features/hr');
const payrollPaths = ['payroll', 'salary-', 'work-entries'];
const files = walk(hrRoot);
let updated = 0;

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  if (content.includes('hr-theme--')) continue;
  if (
    file.includes('design\\hr-bento-card') ||
    file.includes('design/hr-bento-card') ||
    file.includes('design\\hr-page-header') ||
    file.includes('design/hr-page-header') ||
    file.includes('design\\hr-filter-bar') ||
    file.includes('design/hr-filter-bar') ||
    file.includes('design\\hr-stat-card') ||
    file.includes('design/hr-stat-card')
  ) {
    continue;
  }

  const rel = path
    .relative(path.dirname(file), path.join(hrRoot, 'design/hr-design-shared.scss'))
    .replace(/\\/g, '/');
  const normalized = file.replace(/\\/g, '/');
  const isPayroll =
    payrollPaths.some((k) => normalized.includes(k)) || normalized.includes('employee-salaries-tab');
  const themeClass = isPayroll ? 'hr-theme--payroll' : 'hr-theme--enterprise';

  if (!content.includes('@Component')) continue;

  if (!content.includes('host:')) {
    content = content.replace(
      /(@Component\(\{[\s\S]*?)(changeDetection:\s*ChangeDetectionStrategy\.\w+,)/,
      (m, pre, cd) => {
        if (pre.includes('host:')) return m;
        return `${pre}  host: { class: '${themeClass}' },\n  ${cd}`;
      },
    );
  }

  const sharedImport = `'${rel}'`;
  if (content.includes('styleUrls:')) {
    if (!content.includes('hr-design-shared')) {
      content = content.replace(/styleUrls:\s*\[([^\]]+)\]/, (m, inner) => {
        if (inner.includes('hr-design-shared')) return m;
        const trimmed = inner.trim().replace(/,$/, '');
        return `styleUrls: [${trimmed}, ${sharedImport}]`;
      });
    }
  } else if (content.includes('styleUrl:')) {
    if (!content.includes('hr-design-shared')) {
      content = content.replace(
        /styleUrl:\s*'([^']+)'/,
        (m, url) => `styleUrls: ['${url}', ${sharedImport}]`,
      );
    }
  }

  fs.writeFileSync(file, content);
  updated++;
  console.log('Updated:', file);
}
console.log('Total updated:', updated);
