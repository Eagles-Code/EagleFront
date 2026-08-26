import fs from 'fs';
import path from 'path';

const featureRoot = path.resolve('src/app/features');
const transcriptDir =
  'C:/Users/hossa/.cursor/projects/d-Programming-Projects-Web-Applications-EagleFront/agent-transcripts';

const targets = [
  'document-accounting-mappings/document-accounting-mapping-management/document-accounting-mapping-management.component.html',
  'hr/hr-approvals/hr-approvals.component.html',
  'hr/hr-request-management/hr-request-management.component.html',
  'hr/leave-request-management/leave-request-management.component.html',
  'hr/payroll-run-management/payroll-run-management.component.html',
  'hr/payroll-setup-crud/payroll-setup-crud.component.html',
  'hr/salary-rules/salary-rules.component.html',
  'hr/salary-structures/salary-structures.component.html',
  'hr/work-entries/work-entries.component.html',
  'inventory/inventory-batch-management/inventory-batch-management.component.html',
  'manufacturing/material-issue-hub/material-issue-hub.component.html',
  'manufacturing/production-operations-hub/production-operations-hub.component.html',
  'manufacturing/production-receipt-hub/production-receipt-hub.component.html',
];

const paginationConfigs = {
  'document-accounting-mappings/document-accounting-mapping-management/document-accounting-mapping-management.component.html':
    {
      pageIndex: 'pageSlice().idx',
      totalPages: 'totalPages()',
      disabled: 'loading()',
      pageChange: 'goPage($event)',
    },
  'hr/hr-approvals/hr-approvals.component.html': {
    pageIndex: 'pageIndex()',
    totalPages: 'totalPages()',
    disabled: 'loading() || totalCount() === 0',
    ariaLabelKey: "'hrApprovals.reject'",
    pageChange: 'goPage($event)',
    wrapClass: 'ha-pagination',
  },
  'hr/hr-request-management/hr-request-management.component.html': {
    pageIndex: 'pageIndex()',
    totalPages: 'totalPages()',
    disabled: 'loading() || totalCount() === 0',
    pageChange: 'goPage($event)',
    wrapClass: 'hrq-pagination',
  },
  'hr/leave-request-management/leave-request-management.component.html': {
    pageIndex: 'pageSlice().idx',
    totalPages: 'totalPages()',
    disabled: 'loading() || totalCount() === 0',
    ariaLabelKey: "'leaveRequests.view'",
    pageChange: 'goPage($event)',
    wrapClass: 'lrm-pagination',
  },
  'hr/payroll-run-management/payroll-run-management.component.html': {
    pageIndex: 'pageIndex()',
    totalPages: 'totalPages()',
    disabled: 'loading()',
    ariaLabelKey: "'payrollManagement.paginationAria'",
    pageChange: 'goToPage($event + 1)',
    wrapClass: 'prm-pagination',
  },
  'hr/payroll-setup-crud/payroll-setup-crud.component.html': {
    pageIndex: 'pageIndex()',
    totalPages: 'totalPages()',
    disabled: 'loading()',
    ariaLabelKey: "'payrollSetup.common.edit'",
    pageChange: 'goToPage($event + 1)',
    wrapClass: 'prm-pagination',
  },
  'hr/salary-rules/salary-rules.component.html': {
    pageIndex: 'pageIndex()',
    totalPages: 'totalPages()',
    disabled: 'loading()',
    ariaLabelKey: "'payrollSetup.common.edit'",
    pageChange: 'goToPage($event + 1)',
    wrapClass: 'prm-pagination',
  },
  'hr/salary-structures/salary-structures.component.html': {
    pageIndex: 'pageIndex()',
    totalPages: 'totalPages()',
    disabled: 'loading()',
    ariaLabelKey: "'payrollSetup.structures.openRules'",
    pageChange: 'goToPage($event + 1)',
    wrapClass: 'prm-pagination',
  },
  'hr/work-entries/work-entries.component.html': {
    pageIndex: 'pageIndex()',
    totalPages: 'totalPages()',
    disabled: 'loading()',
    ariaLabelKey: "'payrollSetup.runDetails.conflicts'",
    pageChange: 'goToPage($event + 1)',
    wrapClass: 'prm-pagination',
  },
  'inventory/inventory-batch-management/inventory-batch-management.component.html': {
    pageIndex: 'pageSlice().idx',
    totalPages: 'totalPages()',
    disabled: 'loading() || totalCount() === 0',
    pageChange: 'goPage($event)',
    wrapClass: 'ibm-pagination',
  },
  'manufacturing/material-issue-hub/material-issue-hub.component.html': {
    pageIndex: 'pageSlice().idx',
    totalPages: 'totalPages()',
    disabled: 'loading() || totalCount() === 0',
    pageChange: 'goToPage($event + 1)',
    footerClass: 'mpo-table-card__footer',
    summaryKey: 'manufacturingMaterialIssueHub.pagination',
  },
  'manufacturing/production-operations-hub/production-operations-hub.component.html': {
    pageIndex: 'pageSlice().idx',
    totalPages: 'totalPages()',
    disabled: 'loading() || totalCount() === 0',
    pageChange: 'goToPage($event + 1)',
    footerClass: 'mpo-table-card__footer',
    summaryKey: 'manufacturingProductionOperationsHub.pagination',
  },
  'manufacturing/production-receipt-hub/production-receipt-hub.component.html': {
    pageIndex: 'pageSlice().idx',
    totalPages: 'totalPages()',
    disabled: 'loading() || totalCount() === 0',
    pageChange: 'goToPage($event + 1)',
    footerClass: 'mpo-table-card__footer',
    summaryKey: 'manufacturingProductionReceiptHub.pagination',
  },
};

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, files);
    else if (entry.name.endsWith('.jsonl')) files.push(p);
  }
  return files;
}

function basename(relPath) {
  return path.basename(relPath);
}

function extractWrite(raw, filename) {
  let best = '';
  for (const line of raw.split('\n')) {
    if (!line.includes(filename)) continue;
    try {
      const obj = JSON.parse(line);
      for (const item of obj.message?.content ?? []) {
        if (item.type !== 'tool_use' || item.name !== 'Write') continue;
        const input = item.input ?? {};
        if (!input.contents || !String(input.path ?? '').includes(filename)) continue;
        if (input.contents.length > best.length) best = input.contents;
      }
    } catch {
      // ignore
    }
  }
  return best;
}

function extractApplyPatchAdd(raw, filename) {
  let best = '';
  for (const line of raw.split('\n')) {
    if (!line.includes(filename) || !line.includes('ApplyPatch')) continue;
    try {
      const obj = JSON.parse(line);
      for (const item of obj.message?.content ?? []) {
        if (item.type !== 'tool_use' || item.name !== 'ApplyPatch') continue;
        const patch = String(item.input ?? '');
        if (!patch.includes('*** Add File:') || !patch.includes(filename)) continue;
        const lines = patch.split('\n');
        const added = [];
        let inAdd = false;
        for (const ln of lines) {
          if (ln.startsWith('*** Add File:') && ln.includes(filename)) {
            inAdd = true;
            continue;
          }
          if (ln.startsWith('*** ') && inAdd) break;
          if (inAdd && ln.startsWith('+')) added.push(ln.slice(1));
        }
        const content = added.join('\n');
        if (content.length > best.length) best = content;
      }
    } catch {
      // ignore
    }
  }
  return best;
}

function extractApplyPatchRemoved(raw, filename) {
  let best = '';
  for (const line of raw.split('\n')) {
    if (!line.includes(filename) || !line.includes('ApplyPatch')) continue;
    try {
      const obj = JSON.parse(line);
      for (const item of obj.message?.content ?? []) {
        if (item.type !== 'tool_use' || item.name !== 'ApplyPatch') continue;
        const patch = String(item.input ?? '');
        if (!patch.includes('*** Update File:') || !patch.includes(filename)) continue;
        const removed = [];
        for (const ln of patch.split('\n')) {
          if (ln.startsWith('-') && !ln.startsWith('---')) removed.push(ln.slice(1));
        }
        const content = removed.join('\n');
        if (content.length > best.length) best = content;
      }
    } catch {
      // ignore
    }
  }
  return best;
}

function buildPager(config, summaryHtml = '') {
  const aria = config.ariaLabelKey ? `\n  [ariaLabelKey]="${config.ariaLabelKey}"` : '';
  const totalPages = config.totalPages;
  if (config.footerClass) {
    const summary = config.summaryKey
      ? `<p>{{ '${config.summaryKey}' | translate: { from: pageSlice().from, to: pageSlice().to, total: totalCount() } }}</p>`
      : summaryHtml;
    return `<footer class="${config.footerClass}">
          ${summary}
          <app-pagination-nav
            [pageIndex]="${config.pageIndex}"
            [totalPages]="${totalPages}"
            [disabled]="${config.disabled}"
            (pageIndexChange)="${config.pageChange}"
          />
        </footer>`;
  }
  const wrap = config.wrapClass ?? 'app-pagination app-pagination--in-card';
  return `<div class="${wrap}">
      ${summaryHtml}
      <app-pagination-nav
  [pageIndex]="${config.pageIndex}"
  [totalPages]="${totalPages}"
  [disabled]="${config.disabled}"${aria}
  (pageIndexChange)="${config.pageChange}"
/>
    </div>`;
}

function replacePagination(html, relPath, config) {
  let out = html;

  // Remove orphan pagers appended at wrong nesting level.
  out = out.replace(/\n\s*<app-pagination-nav[\s\S]*?\/>\s*(?=\s*\}\s*\n<\/div>)/g, '\n');

  // dam-style inline nav
  out = out.replace(
    /@if \(totalPages\(\) > 1\) \{\s*<nav class="dam-pagination"[\s\S]*?\}\s*/g,
    `${buildPager(config)}\n        `,
  );

  // mpo footer variants
  out = out.replace(/<footer class="mpo-(?:pagination|table-card__footer)">[\s\S]*?<\/footer>/g, buildPager(config));

  // hr approvals / generic nav with pageNumbers
  out = out.replace(
    /<nav[^>]*>[\s\S]*?pageNumbers\(\)[\s\S]*?<\/nav>/g,
    `<app-pagination-nav
  [pageIndex]="${config.pageIndex}"
  [totalPages]="${config.totalPages}"
  [disabled]="${config.disabled}"${config.ariaLabelKey ? `\n  [ariaLabelKey]="${config.ariaLabelKey}"` : ''}
  (pageIndexChange)="${config.pageChange}"
/>`,
  );

  // hrq/prm/lrm footer with page-btn or pageNumbers
  out = out.replace(
    /<div class="[^"]*(?:pagination|__footer|pages)[^"]*">[\s\S]*?(?:pageNumbers\(\)|page-btn)[\s\S]*?<\/div>/g,
    (block) => {
      if (!block.includes('pageNumbers') && !block.includes('page-btn')) return block;
      const summaryMatch = block.match(/<p[\s\S]*?<\/p>/);
      return buildPager(config, summaryMatch?.[0] ?? '');
    },
  );

  // ibm pages block
  out = out.replace(
    /<div class="ibm-pages">[\s\S]*?<\/div>/g,
    `<app-pagination-nav
  [pageIndex]="${config.pageIndex}"
  [totalPages]="${config.totalPages}"
  [disabled]="${config.disabled}"
  (pageIndexChange)="${config.pageChange}"
/>`,
  );

  // prm page footer buttons
  out = out.replace(
    /<div class="prm-page-footer">[\s\S]*?<\/div>/g,
    (block) => {
      if (!block.includes('pageNumbers') && !block.includes('goToPage')) return block;
      const summaryMatch = block.match(/<p[\s\S]*?<\/p>/);
      return buildPager(config, summaryMatch?.[0] ?? '');
    },
  );

  // If still no pager, insert before closing else block.
  if (!out.includes('app-pagination-nav')) {
    out = out.replace(/(\n\s*)\}(\s*\n<\/div>\s*)$/, `$1${buildPager(config)}\n  }$2`);
  }

  // Fix reject modal empty error block in hr-approvals
  if (relPath.includes('hr-approvals')) {
    out = out.replace(
      /@if \(rejectError\(\)\) \{\s*\}/,
      `@if (rejectError()) {
        <p class="ha-modal__error" role="alert">{{ rejectError() }}</p>
      }`,
    );
  }

  if (relPath.includes('leave-request-management')) {
    out = out.replace(
      '<div class="lrm-page"',
      '<div class="lrm-page hr-enterprise-page"',
    );
  }

  return out;
}

const transcriptFiles = walk(transcriptDir);
const report = [];

for (const relPath of targets) {
  const filename = basename(relPath);
  let best = '';
  let source = 'none';
  for (const file of transcriptFiles) {
    const raw = fs.readFileSync(file, 'utf8');
    const write = extractWrite(raw, filename);
    const add = extractApplyPatchAdd(raw, filename);
    const removed = extractApplyPatchRemoved(raw, filename);
    for (const [content, label] of [
      [write, 'Write'],
      [add, 'ApplyPatch Add'],
      [removed, 'ApplyPatch removed'],
    ]) {
      if (content.length > best.length) {
        best = content;
        source = `${label} @ ${path.basename(path.dirname(file))}/${path.basename(file)}`;
      }
    }
  }

  if (!best) {
    report.push({ file: relPath, lines: 0, source, issue: 'NOT FOUND in transcripts' });
    continue;
  }

  const config = paginationConfigs[relPath];
  let html = replacePagination(best, relPath, config);
  html = html.endsWith('\n') ? html : `${html}\n`;
  fs.writeFileSync(path.join(featureRoot, relPath), html, 'utf8');

  const issues = [];
  if (html.includes('pageNumbers')) issues.push('still contains pageNumbers');
  if (!html.includes('app-pagination-nav')) issues.push('missing app-pagination-nav');
  if (!html.trimStart().startsWith('<div')) issues.push('invalid root element');

  report.push({
    file: relPath,
    lines: html.split('\n').length,
    source,
    issue: issues.length ? issues.join('; ') : null,
  });
}

console.log(JSON.stringify(report, null, 2));
