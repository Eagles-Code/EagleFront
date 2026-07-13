import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type AppPageBannerSeverity = 'warn' | 'error' | 'ok' | 'info';

@Component({
  selector: 'app-page-banner',
  template: `
    <div
      class="app-page-banner"
      [attr.data-severity]="severity()"
      [attr.role]="severity() === 'error' ? 'alert' : 'status'"
    >
      <ng-content />
    </div>
  `,
  styleUrl: './app-page-banner.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-page-banner-host',
  },
})
export class AppPageBannerComponent {
  readonly severity = input<AppPageBannerSeverity>('info');
}
