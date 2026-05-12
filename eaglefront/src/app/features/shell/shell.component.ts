import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ThemeService } from '../../core/theme/theme.service';
import type { CurrentUser } from '../../core/models/identity.model';
import type { LocaleId } from '../../core/i18n/locale.util';
import type { ThemeId } from '../../core/theme/theme.constants';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, TranslatePipe],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly themeSvc = inject(ThemeService);

  protected readonly user = this.auth.user;
  protected readonly lang = this.i18n.lang;
  protected readonly theme = this.themeSvc.theme;

  protected setLang(code: LocaleId): void {
    this.i18n.use(code);
  }

  protected setTheme(id: ThemeId): void {
    this.themeSvc.setTheme(id);
  }

  protected displayName(u: CurrentUser): string {
    return this.i18n.lang() === 'en' ? u.fullNameEn : u.fullNameAr;
  }

  protected logout(): void {
    this.auth.clearSession();
    void this.router.navigateByUrl('/login');
  }
}
