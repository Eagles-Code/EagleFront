import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

@Component({
  selector: 'app-shell-page-placeholder',
  imports: [TranslatePipe],
  template: `
    <div class="surface-card shell-placeholder">
      <h1 class="title-sm">{{ titleKey | translate }}</h1>
      <p class="body-sm text-muted">{{ 'shell.placeholder.hint' | translate }}</p>
    </div>
  `,
  styles: `
    .shell-placeholder {
      padding: var(--space-lg);
      max-width: 48rem;
    }

    .title-sm {
      font: var(--font-title-sm);
      margin: 0 0 var(--space-sm);
      color: var(--color-on-surface);
    }

    .body-sm {
      font: var(--font-body-sm);
      margin: 0;
    }

    .text-muted {
      color: var(--color-on-surface-variant);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellPagePlaceholderComponent {
  protected readonly titleKey =
    (inject(ActivatedRoute).snapshot.data as { titleKey?: string }).titleKey ?? 'shell.placeholder.fallback';
}
