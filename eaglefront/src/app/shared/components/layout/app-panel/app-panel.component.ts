import {
  ChangeDetectionStrategy,
  Component,
  input,
  model,
} from '@angular/core';

@Component({
  selector: 'app-panel',
  template: `
    <section class="app-panel">
      @if (header()) {
        @if (toggleable()) {
          <button
            type="button"
            class="app-panel__header app-panel__header--toggle"
            [attr.id]="headerId"
            [attr.aria-expanded]="!collapsed()"
            [attr.aria-controls]="contentId"
            (click)="toggleCollapsed()"
            (keydown)="onHeaderKeydown($event)"
          >
            <span class="app-panel__header-text">{{ header() }}</span>
            <span
              class="app-panel__toggle-icon"
              [class.app-panel__toggle-icon--collapsed]="collapsed()"
              aria-hidden="true"
            ></span>
          </button>
        } @else {
          <div class="app-panel__header" [attr.id]="headerId">
            <span class="app-panel__header-text">{{ header() }}</span>
          </div>
        }
      }

      @if (!collapsed() || !toggleable()) {
        <div
          class="app-panel__content"
          [attr.id]="contentId"
          [attr.role]="toggleable() ? 'region' : null"
          [attr.aria-labelledby]="header() ? headerId : null"
        >
          <ng-content />
        </div>
      }
    </section>
  `,
  styleUrl: './app-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-panel-host',
    '[class.app-panel--collapsed]': 'toggleable() && collapsed()',
  },
})
export class AppPanelComponent {
  readonly header = input<string | null>(null);
  readonly toggleable = input(true);
  readonly collapsed = model(false);

  private static nextId = 0;

  private readonly instanceId = AppPanelComponent.nextId++;
  protected readonly headerId = `app-panel-header-${this.instanceId}`;
  protected readonly contentId = `app-panel-content-${this.instanceId}`;

  protected toggleCollapsed(): void {
    if (!this.toggleable()) {
      return;
    }

    this.collapsed.update((value) => !value);
  }

  protected onHeaderKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.toggleCollapsed();
    }
  }
}
