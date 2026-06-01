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

  protected readonly expandedSectionIds = signal<ReadonlySet<string>>(
    new Set(['core', 'partners']),
  );

  constructor() {
    afterNextRender(() => {
      const id = findSectionIdForUrl(this.router.url);
      if (id) {
        this.expandSection(id);
      }
    });

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        const id = findSectionIdForUrl(e.urlAfterRedirects);
        if (id !== null) {
          this.expandSection(id);
        }
      });
  }

  protected isSectionOpen(id: string): boolean {
    return this.expandedSectionIds().has(id);
  }

  protected toggleSection(id: string): void {
    this.expandedSectionIds.update((cur) => {
      const next = new Set(cur);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  private expandSection(id: string): void {
    this.expandedSectionIds.update((cur) => {
      if (cur.has(id)) {
        return cur;
      }
      const next = new Set(cur);
      next.add(id);
      return next;
    });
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
    // Read user signal so OnPush shell re-renders nav when permissions load.
    void this.auth.user();
    return section.items.filter((item) => this.canShowNavItem(item));
  }

  protected hasVisibleItems(section: ShellNavSection): boolean {
    void this.auth.user();
    return this.visibleItems(section).length > 0;
  }

  private canShowNavItem(item: ShellNavItem): boolean {
    const perm = item.viewPermission?.trim();
    if (!perm) {
      return true;
    }
    return this.auth.hasPermission(perm) || this.auth.tokenHasPermission(perm);
  }
}
