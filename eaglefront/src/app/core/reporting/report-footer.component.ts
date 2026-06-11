import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-report-footer',
  imports: [],
  template: `
    @if (text()) {
      <footer class="report-screen-footer">{{ text() }}</footer>
    }
  `,
  styles: `
    .report-screen-footer {
      margin-top: 0.75rem;
      font-size: 0.78rem;
      color: #666;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportFooterComponent {
  readonly text = input<string | null>(null);
}
