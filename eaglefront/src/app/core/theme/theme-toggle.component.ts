import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '../i18n/translate.pipe';
import { ThemeService } from './theme.service';
import type { ThemeId } from './theme.constants';

@Component({
  selector: 'app-theme-toggle',
  imports: [TranslatePipe],
  template: `
    <div class="app-theme-toggle" role="group" [attr.aria-label]="'theme.ariaGroup' | translate">
      <button
        type="button"
        class="app-theme-toggle__btn"
        [class.app-theme-toggle__btn--active]="theme() === 'light'"
        (click)="setTheme('light')"
        [attr.aria-label]="'theme.light' | translate"
      >
        <span class="material-symbols-outlined" translate="no">light_mode</span>
      </button>
      <button
        type="button"
        class="app-theme-toggle__btn"
        [class.app-theme-toggle__btn--active]="theme() === 'dark'"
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
  private readonly themeSvc = inject(ThemeService);

  protected readonly theme = this.themeSvc.theme;

  protected setTheme(id: ThemeId): void {
    this.themeSvc.setTheme(id);
  }
}
