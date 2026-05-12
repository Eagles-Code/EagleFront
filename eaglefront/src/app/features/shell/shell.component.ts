import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ThemeService } from '../../core/theme/theme.service';
import type { CurrentUser } from '../../core/models/identity.model';
import type { LocaleId } from '../../core/i18n/locale.util';
import type { ThemeId } from '../../core/theme/theme.constants';
import {
  SHELL_NAV_SECTIONS,
  findSectionIdForUrl,
  type ShellNavSection,
} from './shell-nav.config';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly themeSvc = inject(ThemeService);

  protected readonly sections: readonly ShellNavSection[] = SHELL_NAV_SECTIONS;
  protected readonly user = this.auth.user;
  protected readonly lang = this.i18n.lang;
  protected readonly theme = this.themeSvc.theme;

  protected readonly expandedSectionId = signal<string | null>(SHELL_NAV_SECTIONS[0]?.id ?? null);

  constructor() {
    afterNextRender(() => {
      const id = findSectionIdForUrl(this.router.url) ?? SHELL_NAV_SECTIONS[0]?.id ?? null;
      this.expandedSectionId.set(id);
    });

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        const id = findSectionIdForUrl(e.urlAfterRedirects);
        if (id !== null) {
          this.expandedSectionId.set(id);
        }
      });
  }

  protected toggleSection(id: string): void {
    this.expandedSectionId.update((cur) => (cur === id ? null : id));
  }

  protected setLang(code: LocaleId): void {
    this.i18n.use(code);
  }

  protected setTheme(id: ThemeId): void {
    this.themeSvc.setTheme(id);
  }

  protected displayName(u: CurrentUser): string {
    return this.i18n.lang() === 'en' ? u.fullNameEn : u.fullNameAr;
  }

  protected initials(u: CurrentUser): string {
    const name = this.displayName(u).trim();
    if (!name) {
      return '?';
    }
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return parts[0]!.slice(0, 2).toUpperCase();
    }
    return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
  }

  protected logout(): void {
    this.auth.clearSession();
    void this.router.navigateByUrl('/login');
  }
}
