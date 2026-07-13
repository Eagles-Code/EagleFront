import fs from 'node:fs';
import path from 'node:path';
import { globSync } from 'glob';

const root = path.resolve('src/app/features');

function fixListFilters(html) {
  if (!html.includes('<ng-container listFilters>')) {
    return html;
  }

  const tableIdx = html.indexOf('<app-table');
  const filtersIdx = html.indexOf('<ng-container listFilters>');
  if (filtersIdx === -1 || tableIdx === -1 || filtersIdx < tableIdx) {
    return html;
  }

  const filtersEnd = html.indexOf('</ng-container>', filtersIdx);
  if (filtersEnd === -1) {
    return html;
  }

  let inner = html.slice(filtersIdx + '<ng-container listFilters>'.length, filtersEnd).trim();

  const refreshRe =
    /<app-icon-button[\s\S]*?\blistToolbarEnd\b[\s\S]*?\/>/i;
  const refreshMatch = inner.match(refreshRe);
  let refreshBtn = '';
  if (refreshMatch) {
    refreshBtn = refreshMatch[0].replace(/\s*\n?\s*/g, (m) => (m.includes('\n') ? '\n' : m)).trim();
    refreshBtn = refreshBtn.replace(/\s+/g, ' ').replace(/> /g, '>').replace(/ </g, '<');
    // Normalize multiline icon-button back to readable block
    refreshBtn = refreshMatch[0]
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .join('\n    ');
    inner = inner.replace(refreshRe, '').trim();
  }

  const filtersBlock = inner.includes('\n')
    ? `<ng-container listFilters>\n    ${inner.split('\n').join('\n    ')}\n  </ng-container>`
    : `<ng-container listFilters>${inner ? `\n    ${inner}\n  ` : ' '}</ng-container>`;

  const without = html.slice(0, filtersIdx) + html.slice(filtersEnd + '</ng-container>'.length);
  const cleaned = without.replace(/\n\s*\n\s*\n/g, '\n\n');

  const insertAt = cleaned.indexOf('<app-table');
  if (insertAt === -1) {
    return html;
  }

  const prefix = cleaned.slice(0, insertAt).replace(/\s+$/, '');
  const suffix = cleaned.slice(insertAt);

  const parts = [prefix, '', filtersBlock];
  if (refreshBtn) {
    parts.push('', refreshBtn);
  }
  parts.push('', suffix);

  return parts.join('\n  ') + (cleaned.endsWith('\n') ? '' : '\n');
}

function patchUiMessages() {
  const file = path.resolve('src/app/core/i18n/messages/ui.messages.ts');
  let s = fs.readFileSync(file, 'utf8');
  if (!s.includes('app-table.messages')) {
    s = s.replace(
      "import { AR_PRINT_EXPORT_MESSAGES, EN_PRINT_EXPORT_MESSAGES } from './print-export.messages';",
      "import { AR_PRINT_EXPORT_MESSAGES, EN_PRINT_EXPORT_MESSAGES } from './print-export.messages';\nimport { AR_APP_TABLE_MESSAGES, EN_APP_TABLE_MESSAGES } from './app-table.messages';",
    );
    s = s.replace(
      '  ...AR_PRINT_EXPORT_MESSAGES,\n  journalEntryShared:',
      '  ...AR_PRINT_EXPORT_MESSAGES,\n  ...AR_APP_TABLE_MESSAGES,\n  journalEntryShared:',
    );
    s = s.replace(
      '  ...EN_PRINT_EXPORT_MESSAGES,\n  journalEntryShared:',
      '  ...EN_PRINT_EXPORT_MESSAGES,\n  ...EN_APP_TABLE_MESSAGES,\n  journalEntryShared:',
    );
    fs.writeFileSync(file, s);
    console.log('Patched ui.messages.ts with app-table translations');
  }
}

const cellFixes = [
  {
    file: 'tax-rates/tax-rate-management/tax-rate-management.component.html',
    replacements: [
      [
        `<ng-template appTableCell="code" let-row>
          <app-icon-button
        icon="pi pi-eye"
        [ariaLabel]="'taxRateManagement.actionViewAria' | translate"
        [disabled]="rowActionsBlocked(row)"
        (clicked)="openDetails(row)"
      />
        </ng-template>

        <ng-template appTableCell="name" let-row>
          <div class="trm-name">
            <span class="trm-name__avatar" aria-hidden="true">{{ taxInitial(row) }}</span>
            <div class="trm-name__text">
              <app-icon-button
        icon="pi pi-eye"
        [ariaLabel]="'taxRateManagement.actionViewAria' | translate"
        [disabled]="rowActionsBlocked(row)"
        (clicked)="openDetails(row)"
      />
              <span class="trm-name__secondary">{{ taxNameSecondary(row) }}</span>
            </div>
          </div>
        </ng-template>`,
        `<ng-template appTableCell="code" let-row>
          <span class="trm-table__mono">{{ row.code }}</span>
        </ng-template>

        <ng-template appTableCell="name" let-row>
          <div class="trm-name">
            <span class="trm-name__avatar" aria-hidden="true">{{ taxInitial(row) }}</span>
            <div class="trm-name__text">
              <span class="trm-name__primary">{{ taxName(row) }}</span>
              <span class="trm-name__secondary">{{ taxNameSecondary(row) }}</span>
            </div>
          </div>
        </ng-template>`,
      ],
    ],
  },
  {
    file: 'sequences/sequence-management/sequence-management.component.html',
    replacements: [
      [
        `<ng-template appTableCell="name" let-row>
          <app-icon-button
        icon="pi pi-eye"
        [ariaLabel]="'sequenceManagement.actionViewAria' | translate"
        [disabled]="rowActionsBlocked(row)"
        (clicked)="openDetails(row)"
      />
        </ng-template>`,
        `<ng-template appTableCell="name" let-row>
          <div class="sqm-name">
            <span class="sqm-name__avatar" aria-hidden="true">{{ sequenceName(row).charAt(0) || '?' }}</span>
            <div class="sqm-name__text">
              <span class="sqm-name__primary">{{ sequenceName(row) }}</span>
              <span class="sqm-name__secondary">{{ sequenceNameSecondary(row) }}</span>
            </div>
          </div>
        </ng-template>`,
      ],
    ],
  },
  {
    file: 'warehouses/warehouse-management/warehouse-management.component.html',
    replacements: [
      [
        `<ng-template appTableCell="name" let-row>
          <app-icon-button
        icon="pi pi-eye"
        [ariaLabel]="'warehouseManagement.actionViewAria' | translate"
        [disabled]="rowActionsBlocked(row)"
        (clicked)="openDetails(row)"
      />
        </ng-template>`,
        `<ng-template appTableCell="name" let-row>
          <div class="wm-name">
            <span class="wm-name__avatar" aria-hidden="true">{{ warehouseInitial(row) }}</span>
            <div class="wm-name__text">
              <span class="wm-name__primary">{{ warehouseName(row) }}</span>
              <span class="wm-name__secondary">{{ warehouseNameSecondary(row) }}</span>
            </div>
          </div>
        </ng-template>`,
      ],
    ],
  },
];

patchUiMessages();

for (const rel of globSync(`${root}/**/*-management.component.html`)) {
  const before = fs.readFileSync(rel, 'utf8');
  let html = fixListFilters(before);
  if (html !== before) {
    fs.writeFileSync(rel, html);
    console.log('Fixed listFilters:', path.relative(process.cwd(), rel));
  }
}

for (const { file, replacements } of cellFixes) {
  const full = path.join(root, file);
  let html = fs.readFileSync(full, 'utf8');
  for (const [from, to] of replacements) {
    if (html.includes(from)) {
      html = html.replace(from, to);
    }
  }
  fs.writeFileSync(full, html);
  console.log('Fixed cells:', file);
}
