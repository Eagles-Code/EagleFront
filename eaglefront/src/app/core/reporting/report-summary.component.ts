import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { PrintSummaryCard } from '../print-export/models/print-document.model';

@Component({
  selector: 'app-report-summary',
  imports: [],
  template: `
    @if (cards().length > 0) {
      <div class="report-summary-cards">
        @for (card of cards(); track card.label) {
          <div class="report-summary-card">
            <div class="report-summary-label">{{ card.label }}</div>
            <div class="report-summary-value">{{ card.value }}</div>
          </div>
        }
      </div>
    }
  `,
  styles: `
    .report-summary-cards {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
    }
    .report-summary-card {
      flex: 1 1 8rem;
      border: 1px solid #d0d5dd;
      border-radius: 4px;
      padding: 0.45rem 0.6rem;
      background: #f8f9fb;
    }
    .report-summary-label {
      font-size: 0.72rem;
      color: #555;
    }
    .report-summary-value {
      font-weight: 700;
      margin-top: 0.15rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportSummaryComponent {
  readonly cards = input<PrintSummaryCard[]>([]);
}
