import { Directive, input } from '@angular/core';

/**
 * Shared interactive-control inputs used by buttons, fields, and overlays.
 * Extend this class to avoid duplicating disabled/loading/a11y contracts.
 */
@Directive()
export abstract class AppControlBase {
  readonly disabled = input(false);
  readonly loading = input(false);
  readonly readonly = input(false);
  readonly invalid = input(false);
  readonly required = input(false);
  readonly inputId = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);

  protected isInteractionBlocked(): boolean {
    return this.disabled() || this.loading();
  }
}
