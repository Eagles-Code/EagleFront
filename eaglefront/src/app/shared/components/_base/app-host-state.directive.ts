import { Directive, input } from '@angular/core';

/**
 * Applies shared a11y / state host bindings for interactive shared components.
 */
@Directive({
  selector: '[appHostState]',
  host: {
    '[attr.aria-busy]': 'loading() ? true : null',
    '[attr.aria-disabled]': 'disabled() ? true : null',
    '[attr.aria-invalid]': 'invalid() ? true : null',
    '[attr.data-loading]': 'loading() ? true : null',
    '[class.app-control--disabled]': 'disabled()',
    '[class.app-control--loading]': 'loading()',
    '[class.app-control--invalid]': 'invalid()',
  },
})
export class AppHostStateDirective {
  readonly disabled = input(false);
  readonly loading = input(false);
  readonly invalid = input(false);
}
