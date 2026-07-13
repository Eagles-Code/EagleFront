import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

type AppDividerAlign = 'left' | 'center' | 'right' | 'start' | 'end';

@Component({
  selector: 'app-divider',
  template: `
    @if (orientation() === 'vertical') {
      <div
        class="app-divider app-divider--vertical"
        role="separator"
        aria-orientation="vertical"
      >
        @if (label()) {
          <span class="app-divider__label">{{ label() }}</span>
        }
      </div>
    } @else {
      <div class="app-divider app-divider--horizontal" role="separator">
        @if (label()) {
          <span
            class="app-divider__label app-divider__label--{{ resolvedAlign() }}"
          >
            {{ label() }}
          </span>
        }
      </div>
    }
  `,
  styleUrl: './app-divider.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppDividerComponent {
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
  readonly label = input<string | null>(null);
  readonly align = input<AppDividerAlign>('center');

  protected readonly resolvedAlign = computed(() => {
    const value = this.align();

    if (value === 'left' || value === 'start') {
      return 'start';
    }

    if (value === 'right' || value === 'end') {
      return 'end';
    }

    return 'center';
  });
}
