import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-report-header',
  imports: [],
  template: `
    <header class="report-screen-header">
      <div class="report-screen-header__main">
        <h1 class="report-screen-title">{{ title() }}</h1>
        @if (subtitle()) {
          <p class="report-screen-subtitle">{{ subtitle() }}</p>
        }
      </div>
      @if (branchLabel()) {
        <span class="report-screen-branch">{{ branchLabel() }}</span>
      }
    </header>
  `,
  styles: `
    .report-screen-header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      margin-bottom: 0.75rem;
    }
    .report-screen-title {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 700;
    }
    .report-screen-subtitle {
      margin: 0.25rem 0 0;
      font-size: 0.85rem;
      color: #555;
    }
    .report-screen-branch {
      font-size: 0.8rem;
      padding: 0.2rem 0.55rem;
      border-radius: 999px;
      background: #eef2f7;
      color: #334;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly branchLabel = input<string | null>(null);
}
