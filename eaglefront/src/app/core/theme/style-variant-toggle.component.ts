import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '../i18n/translate.pipe';
import { StyleVariantService } from './style-variant.service';
import type { StyleVariantId } from './style-variant.constants';

@Component({
  selector: 'app-style-variant-toggle',
  imports: [TranslatePipe],
  template: `
    <div class="app-theme-toggle" role="group" [attr.aria-label]="'styleVariant.ariaGroup' | translate">
      <button
        type="button"
        class="app-theme-toggle__btn"
        [class.app-theme-toggle__btn--active]="variant() === 'default'"
        (click)="setVariant('default')"
        [attr.aria-label]="'styleVariant.default' | translate"
        [attr.title]="'styleVariant.default' | translate"
      >
        <span class="material-symbols-outlined" translate="no">corporate_fare</span>
      </button>
      <button
        type="button"
        class="app-theme-toggle__btn"
        [class.app-theme-toggle__btn--active]="variant() === 'luminous'"
        (click)="setVariant('luminous')"
        [attr.aria-label]="'styleVariant.luminous' | translate"
        [attr.title]="'styleVariant.luminous' | translate"
      >
        <span class="material-symbols-outlined" translate="no">auto_awesome</span>
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StyleVariantToggleComponent {
  private readonly styleVariantSvc = inject(StyleVariantService);

  protected readonly variant = this.styleVariantSvc.variant;

  protected setVariant(id: StyleVariantId): void {
    this.styleVariantSvc.setVariant(id);
  }
}
