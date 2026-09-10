import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  HostListener,
  inject,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ThemeToggleComponent } from '../../core/theme/theme-toggle.component';
import { userDisplayName, userInitials } from '../../core/identity/user-display';
import type { CurrentUser } from '../../core/models/identity.model';
import { NotificationHubService } from '../../core/notifications/notification-hub.service';
import { NotificationSoundService } from '../../core/notifications/notification-sound.service';
import { NotificationsService } from '../../core/notifications/notifications.service';
import { ChatHubService } from '../../core/chat/chat-hub.service';
import { ChatSoundService } from '../../core/chat/chat-sound.service';
import { ChatService } from '../../core/chat/chat.service';
import { CHAT_PERMISSIONS } from '../../core/chat/chat-permissions';
import { AI_ASSISTANT_PERMISSIONS } from '../../core/ai-assistant/ai-assistant-permissions';
import { NotificationDropdownComponent } from '../notifications/notification-dropdown.component';
import { ChatDockComponent } from '../chat/chat-dock/chat-dock.component';
import { AiAssistantDockComponent } from '../ai-assistant/ai-assistant-dock/ai-assistant-dock.component';
import { MessageDropdownComponent } from '../chat/message-dropdown.component';
import { PrintPreviewDialogComponent } from '../../core/print-export/components/print-preview-dialog/print-preview-dialog.component';
import { TimesheetTimerFloatComponent } from '../projects/timesheet-timer-float/timesheet-timer-float.component';
import { FilterSuggestionsOverlayService } from '../../core/ui/filter-suggestions-overlay.service';
import { GlobalSearchService } from '../../core/global-search/global-search.service';
import type { GlobalSearchResult } from '../../core/global-search/global-search.types';
import { GlobalSearchPanelComponent } from './global-search-panel/global-search-panel.component';
import { MasterDataImportCommitFloatComponent } from '../data-import/master-data-import-commit-float/master-data-import-commit-float.component';
import { TrialVersionLabelComponent } from '../../core/ui/trial-version-label.component';
import {
  SHELL_NAV_SECTIONS,
  findSectionIdForUrl,
  urlMatchesNavItem,
  type ShellNavItem,
  type ShellNavSection,
} from './shell-nav.config';

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TranslatePipe,
    NotificationDropdownComponent,
    MessageDropdownComponent,
    PrintPreviewDialogComponent,
    ChatDockComponent,
    AiAssistantDockComponent,
    TimesheetTimerFloatComponent,
    ThemeToggleComponent,
    GlobalSearchPanelComponent,
    MasterDataImportCommitFloatComponent,
    TrialVersionLabelComponent,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notificationHub = inject(NotificationHubService);
  private readonly notificationSound = inject(NotificationSoundService);
  private readonly notifications = inject(NotificationsService);
  private readonly chatHub = inject(ChatHubService);
  private readonly chatSound = inject(ChatSoundService);
  private readonly chat = inject(ChatService);
  private readonly document = inject(DOCUMENT);
  private readonly globalSearch = inject(GlobalSearchService);
  private readonly filterSuggestionsOverlay = inject(FilterSuggestionsOverlayService);

  private searchDebounceId?: ReturnType<typeof setTimeout>;
  private searchRequestId = 0;

  protected readonly unreadNotifications = this.notifications.unreadCount;
  protected readonly unreadMessages = this.chat.unreadCount;
  protected readonly showNotifications = signal(false);
  protected readonly showMessages = signal(false);
  protected readonly mobileNavOpen = signal(false);
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly showSearchPanel = signal(false);
  protected readonly searchLoading = signal(false);
  protected readonly searchResult = signal<GlobalSearchResult | null>(null);

  protected readonly sections = SHELL_NAV_SECTIONS;
  protected readonly user = this.auth.user;
  protected readonly lang = this.i18n.lang;
  protected readonly expandedSectionIds = signal<ReadonlySet<string>>(new Set());
  protected readonly currentUrl = signal(this.router.url);

  constructor() {
    if (isPlatformBrowser(this.platformId) && this.auth.hasAccessToken()) {
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed()).subscribe();
    }

    afterNextRender(() => {
      this.notificationSound.warmUp();
      this.chatSound.warmUp();
      this.notificationHub.connect();
      this.filterSuggestionsOverlay.attach();
      const id = findSectionIdForUrl(this.router.url);
      if (id) {
        this.expandSection(id);
      }
    });

    this.destroyRef.onDestroy(() => this.filterSuggestionsOverlay.detach());

    effect(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }
      void this.auth.user();
      if (this.canShowChat()) {
        this.chatHub.connect();
      }
    });

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        this.currentUrl.set(e.urlAfterRedirects);
        this.mobileNavOpen.set(false);
        this.closeSearchPanel();
        const id = findSectionIdForUrl(e.urlAfterRedirects);
        if (id !== null) {
          this.expandSection(id);
        }
      });

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });

    effect((onCleanup) => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }
      this.document.body.style.overflow = this.mobileNavOpen() ? 'hidden' : '';
      onCleanup(() => {
        this.document.body.style.overflow = '';
      });
    });
  }

  @HostListener('document:keydown.escape')
  protected onEscapeKey(): void {
    if (this.showSearchPanel()) {
      this.closeSearchPanel();
      return;
    }
    if (this.mobileNavOpen()) {
      this.closeMobileNav();
    }
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    this.showSearchPanel.set(true);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.runSearch(value);
    }, 300);
  }

  protected onSearchFocus(): void {
    this.showSearchPanel.set(true);
    if (this.searchInput().trim()) {
      this.runSearch(this.searchInput());
    }
  }

  protected closeSearchPanel(): void {
    this.showSearchPanel.set(false);
  }

  private runSearch(value: string): void {
    const term = value.trim();
    this.searchQuery.set(term);
    if (!term) {
      this.searchLoading.set(false);
      this.searchResult.set(null);
      return;
    }

    const requestId = ++this.searchRequestId;
    this.searchLoading.set(true);
    this.globalSearch.search(term).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (requestId !== this.searchRequestId) {
          return;
        }
        this.searchResult.set(result);
        this.searchLoading.set(false);
      },
      error: () => {
        if (requestId !== this.searchRequestId) {
          return;
        }
        this.searchResult.set({ sections: [] });
        this.searchLoading.set(false);
      },
    });
  }

  protected toggleMobileNav(): void {
    this.mobileNavOpen.update((open) => !open);
  }

  protected closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }

  protected isSectionOpen(id: string): boolean {
    return this.expandedSectionIds().has(id);
  }

  protected toggleSection(id: string): void {
    this.expandedSectionIds.update((cur) => {
      if (cur.has(id)) {
        return new Set();
      }
      return new Set([id]);
    });
  }

  private expandSection(id: string): void {
    this.expandedSectionIds.set(new Set([id]));
  }

  protected toggleLang(): void {
    this.i18n.use(this.lang() === 'ar' ? 'en' : 'ar');
  }

  protected displayName(u: CurrentUser): string {
    return userDisplayName(u, this.i18n.lang());
  }

  protected initials(u: CurrentUser): string {
    return userInitials(u, this.i18n.lang());
  }

  protected toggleNotifications(): void {
    this.showNotifications.update((v) => !v);
    if (this.showNotifications()) {
      this.notifications.refreshUnreadCount().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    }
  }

  protected toggleMessages(event: MouseEvent): void {
    event.stopPropagation();
    this.showMessages.update((value) => !value);
    this.chat.refreshUnreadCount().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  protected canShowChat(): boolean {
    void this.auth.user();
    return this.auth.hasPermission(CHAT_PERMISSIONS.view) || this.auth.tokenHasPermission(CHAT_PERMISSIONS.view);
  }

  protected canShowAiAssistant(): boolean {
    void this.auth.user();
    return (
      this.auth.hasPermission(AI_ASSISTANT_PERMISSIONS.use)
      || this.auth.tokenHasPermission(AI_ASSISTANT_PERMISSIONS.use)
    );
  }

  protected logout(): void {
    this.notificationHub.disconnect();
    this.chatHub.disconnect();
    this.auth.clearSession();
    void this.router.navigateByUrl('/login');
  }

  protected isNavItemActive(item: ShellNavItem): boolean {
    return urlMatchesNavItem(this.currentUrl(), item);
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
    const aliases = item.viewPermissions?.filter((p) => p.trim().length > 0);
    if (aliases?.length) {
      return aliases.some((p) => this.auth.hasPermission(p) || this.auth.tokenHasPermission(p));
    }
    const perm = item.viewPermission?.trim();
    if (!perm) {
      return true;
    }
    return this.auth.hasPermission(perm) || this.auth.tokenHasPermission(perm);
  }
}
