import { Directive, input, model, output } from '@angular/core';

/**
 * Shared open/close contract for dialogs and drawers.
 */
@Directive()
export abstract class AppOverlayBase {
  readonly visible = model(false);
  readonly header = input<string>('');
  readonly closable = input(true);
  readonly modal = input(true);
  readonly dismissableMask = input(true);
  readonly styleClass = input<string>('');
  readonly closed = output<void>();

  protected onHide(): void {
    this.visible.set(false);
    this.closed.emit();
  }

  protected close(): void {
    this.onHide();
  }
}
