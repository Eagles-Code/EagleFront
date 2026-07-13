import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-toolbar',
  template: `
    <div class="app-toolbar" role="toolbar">
      <div class="app-toolbar__start">
        <ng-content select="[toolbarStart]" />
      </div>

      <div class="app-toolbar__center">
        <ng-content />
      </div>

      <div class="app-toolbar__end">
        <ng-content select="[toolbarEnd]" />
      </div>
    </div>
  `,
  styleUrl: './app-toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-toolbar-host',
  },
})
export class AppToolbarComponent {}
