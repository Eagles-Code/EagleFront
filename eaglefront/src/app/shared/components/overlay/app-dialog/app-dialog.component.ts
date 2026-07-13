import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Dialog } from 'primeng/dialog';
import { AppOverlayBase } from '../../_base/app-overlay.base';

@Component({
  selector: 'app-dialog',
  imports: [Dialog],
  template: `
    <p-dialog
      [(visible)]="visible"
      [header]="header()"
      [closable]="closable()"
      [modal]="modal()"
      [dismissableMask]="dismissableMask()"
      [styleClass]="styleClass()"
      [style]="dialogStyle()"
      [maximizable]="maximizable()"
      [blockScroll]="blockScroll()"
      [contentStyleClass]="contentStyleClass()"
      (onHide)="handleHide()"
    >
      <ng-content />
      <ng-content select="[dialogFooter]" ngProjectAs="p-footer" />
    </p-dialog>
  `,
  styleUrl: './app-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppDialogComponent extends AppOverlayBase {
  readonly width = input<string | null>(null);
  readonly maximizable = input(false);
  readonly blockScroll = input(true);
  readonly contentStyleClass = input<string>('');

  protected readonly dialogStyle = computed(() => {
    const w = this.width();
    return w ? { width: w } : undefined;
  });

  protected handleHide(): void {
    this.onHide();
  }
}
