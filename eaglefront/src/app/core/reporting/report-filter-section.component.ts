import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { PrintFilterEntry } from '../print-export/models/print-document.model';

@Component({
  selector: 'app-report-filter-section',
  imports: [],
  template: `
    @if (filters().length > 0) {
      <div class="report-filters">
        @for (filter of filters(); track filter.label) {
          <div class="report-filter-item">
            <span class="report-filter-label">{{ filter.label }}:</span>
            <span class="report-filter-value">{{ filter.value }}</span>
          </div>
        }
      </div>
    }
  `,
  styles: `
    .report-filters {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem 0.85rem;
      margin-bottom: 0.75rem;
      font-size: 0.82rem;
    }
    .report-filter-label {
      color: #555;
    }
    .report-filter-value {
      font-weight: 600;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportFilterSectionComponent {
  readonly filters = input<PrintFilterEntry[]>([]);
}
