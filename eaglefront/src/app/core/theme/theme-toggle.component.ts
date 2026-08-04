import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '../i18n/translate.pipe';
import { AppearanceService } from './appearance.service';
import type { ThemeId } from './theme.constants';

@Component({
  selector: 'app-theme-toggle',
  imports: [TranslatePipe],
  template: `
    <div class="app-theme-toggle" role="group" [attr.aria-label]="'theme.ariaGroup' | translate">
      <button
        type="button"
        class="app-theme-toggle__btn"
        [class.app-theme-toggle__btn--active]="themeMode() === 'light'"
        (click)="setTheme('light')"
        [attr.aria-label]="'theme.light' | translate"
      >
        <span class="material-symbols-outlined" translate="no">light_mode</span>
      </button>
      <button
        type="button"
        class="app-theme-toggle__btn"
        [class.app-theme-toggle__btn--active]="themeMode() === 'dark'"
        (click)="setTheme('dark')"
        [attr.aria-label]="'theme.dark' | translate"
      >
        <span class="material-symbols-outlined" translate="no">dark_mode</span>
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemeToggleComponent {
  private readonly appearanceSvc = inject(AppearanceService);

  protected readonly themeMode = this.appearanceSvc.themeMode;

  protected setTheme(id: ThemeId): void {
    this.appearanceSvc.setThemeMode(id);
  }
}
