import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

@Component({
  selector: 'app-serial-verify-panel',
  imports: [TranslatePipe],
  template: `
    @if (messageKey()) {
      <p class="svp" [class.svp--warn]="variant() === 'warn'" [class.svp--ok]="variant() === 'ok'">
        {{ messageKey()! | translate: messageParams() }}
      </p>
    }
  `,
  styles: [
    `
      .svp {
        margin: 0.35rem 0 0;
        font-size: 0.875rem;
        color: var(--text-secondary, #64748b);
      }
      .svp--ok {
        color: var(--success-text, #15803d);
      }
      .svp--warn {
        color: var(--danger-text, #b91c1c);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SerialVerifyPanelComponent {
  readonly messageKey = input<string | null>(null);
  readonly messageParams = input<Record<string, string>>({});
  readonly variant = input<'info' | 'ok' | 'warn'>('info');
}
