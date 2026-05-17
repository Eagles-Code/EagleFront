import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ThemeService } from '../../core/theme/theme.service';
import { userDisplayName, userInitials } from '../../core/identity/user-display';
import type { CurrentUser } from '../../core/models/identity.model';
import type { ThemeId } from '../../core/theme/theme.constants';
import {
  SHELL_NAV_SECTIONS,
  findSectionIdForUrl,
  type ShellNavItem,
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

  protected readonly sections = SHELL_NAV_SECTIONS;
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

  protected toggleLang(): void {
    this.i18n.use(this.lang() === 'ar' ? 'en' : 'ar');
  }

  protected setTheme(id: ThemeId): void {
    this.themeSvc.setTheme(id);
  }

  protected displayName(u: CurrentUser): string {
    return userDisplayName(u, this.i18n.lang());
  }

  protected initials(u: CurrentUser): string {
    return userInitials(u, this.i18n.lang());
  }

  protected logout(): void {
    this.auth.clearSession();
    void this.router.navigateByUrl('/login');
  }

  protected visibleItems(section: ShellNavSection): ShellNavItem[] {
    return section.items.filter((item) => this.canShowNavItem(item));
  }

  protected hasVisibleItems(section: ShellNavSection): boolean {
    return this.visibleItems(section).length > 0;
  }

  private canShowNavItem(item: ShellNavItem): boolean {
    const perm = item.viewPermission?.trim();
    if (!perm) {
      return true;
    }
    return this.auth.hasPermission(perm);
  }
}
