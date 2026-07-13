import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { AppOverlayBase } from '../../_base/app-overlay.base';
import { AppButtonComponent } from '../../forms/app-button/app-button.component';
import { AppDialogComponent } from '../app-dialog/app-dialog.component';

@Component({
  selector: 'app-delete-dialog',
  imports: [AppDialogComponent, AppButtonComponent],
  template: `
    <app-dialog
      [(visible)]="visible"
      [header]="resolvedHeader()"
      [closable]="closable()"
      [modal]="modal()"
      [dismissableMask]="dismissableMask()"
      [styleClass]="styleClass()"
      [width]="width()"
      [blockScroll]="blockScroll()"
    >
      <p class="app-delete-dialog__message">{{ resolvedMessage() }}</p>

      <div dialogFooter class="app-delete-dialog__footer">
        <app-button
          [label]="cancelLabel()"
          variant="text"
          [disabled]="loading()"
          (clicked)="handleCancel()"
        />
        <app-button
          [label]="confirmLabel()"
          severity="danger"
          [loading]="loading()"
          (clicked)="handleConfirm()"
        />
      </div>
    </app-dialog>
  `,
  styleUrl: './app-delete-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppDeleteDialogComponent extends AppOverlayBase {
  readonly entityLabel = input.required<string>();
  readonly message = input<string | null>(null);
  readonly confirmLabel = input('Delete');
  readonly cancelLabel = input('Cancel');
  readonly width = input<string | null>('28rem');
  readonly blockScroll = input(true);
  readonly loading = input(false);

  readonly confirmed = output<void>({ alias: 'confirmDelete' });

  protected readonly resolvedHeader = computed(() => this.header() || 'Delete');

  protected readonly resolvedMessage = computed(() => {
    const override = this.message();
    if (override) {
      return override;
    }

    return `Are you sure you want to delete ${this.entityLabel()}?`;
  });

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

    this.close();
  }
}
