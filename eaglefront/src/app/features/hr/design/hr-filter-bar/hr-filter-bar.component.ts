import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Layout wrapper for filter controls — content via ng-content */
@Component({
  selector: 'app-hr-filter-bar',
  template: `<div class="hr-filter-bar hr-card"><ng-content /></div>`,
  styleUrl: './hr-filter-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrFilterBarComponent {}
