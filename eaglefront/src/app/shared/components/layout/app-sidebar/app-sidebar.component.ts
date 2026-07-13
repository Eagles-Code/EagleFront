import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

@Component({
  selector: 'app-sidebar',
  template: `
    <aside
      class="app-sidebar"
      [attr.aria-label]="ariaLabel() ?? null"
      [style.inlineSize]="resolvedWidth()"
    >
      <header class="app-sidebar__header">
        <ng-content select="[sidebarHeader]" />
      </header>

      <nav class="app-sidebar__nav">
        <ng-content />
      </nav>

      <footer class="app-sidebar__footer">
        <ng-content select="[sidebarFooter]" />
      </footer>
    </aside>
  `,
  styleUrl: './app-sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-sidebar-host',
    '[class.app-sidebar-host--collapsed]': 'collapsed()',
  },
})
export class AppSidebarComponent {
  readonly collapsed = model(false);
  readonly width = input('16rem');
  readonly collapsedWidth = input('4rem');
  readonly ariaLabel = input<string | null>(null);

  protected resolvedWidth(): string {
    return this.collapsed() ? this.collapsedWidth() : this.width();
  }
}
