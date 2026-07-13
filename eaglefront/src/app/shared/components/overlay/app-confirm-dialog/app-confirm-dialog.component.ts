import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { AppOverlayBase } from '../../_base/app-overlay.base';
import type { AppButtonSeverity } from '../../_base/models';
import { AppButtonComponent } from '../../forms/app-button/app-button.component';
import { AppDialogComponent } from '../app-dialog/app-dialog.component';

@Component({
  selector: 'app-confirm-dialog',
  imports: [AppDialogComponent, AppButtonComponent],
  template: `
    <app-dialog
      [(visible)]="visible"
      [header]="header()"
      [closable]="closable()"
      [modal]="modal()"
      [dismissableMask]="dismissableMask()"
      [styleClass]="styleClass()"
      [width]="width()"
      [blockScroll]="blockScroll()"
    >
      <p class="app-confirm-dialog__message">{{ message() }}</p>

      <div dialogFooter class="app-confirm-dialog__footer">
        <app-button
          [label]="cancelLabel()"
          variant="text"
          [disabled]="loading()"
          (clicked)="handleCancel()"
        />
        <app-button
          [label]="confirmLabel()"
          [severity]="severity()"
          [loading]="loading()"
          (clicked)="handleConfirm()"
        />
      </div>
    </app-dialog>
  `,
  styleUrl: './app-confirm-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppConfirmDialogComponent extends AppOverlayBase {
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirm');
  readonly cancelLabel = input('Cancel');
  readonly severity = input<AppButtonSeverity | undefined>(undefined);
  readonly width = input<string | null>('28rem');
  readonly blockScroll = input(true);
  readonly loading = input(false);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  protected handleConfirm(): void {
    if (this.loading()) {
      return;
    }

    this.confirmed.emit();
  }

  protected handleCancel(): void {
    if (this.loading()) {
      return;
    }

    this.cancelled.emit();
    this.close();
  }
}
