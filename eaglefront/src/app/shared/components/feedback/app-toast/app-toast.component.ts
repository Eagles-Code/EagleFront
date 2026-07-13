import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';

@Component({
  selector: 'app-toast',
  template: `
    @if (toast.active(); as activeToast) {
      <div class="app-toast" role="status" aria-live="polite">
        <div class="app-toast__content">
          <strong class="app-toast__title">{{ activeToast.title }}</strong>
          @if (activeToast.body) {
            <p class="app-toast__body">{{ activeToast.body }}</p>
          }
        </div>

        <button
          type="button"
          class="app-toast__dismiss"
          aria-label="Dismiss notification"
          (click)="handleDismiss(activeToast.id)"
        >
          <span class="material-symbols-outlined" translate="no">close</span>
        </button>
      </div>
    }
  `,
  styleUrl: './app-toast.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppToastComponent {
  protected readonly toast = inject(ToastService);

  protected handleDismiss(id: number): void {
    this.toast.dismiss(id);
  }
}
