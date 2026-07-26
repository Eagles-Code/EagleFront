import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, finalize } from 'rxjs/operators';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ThemeService } from '../../core/theme/theme.service';
import { userDisplayName, userInitials } from '../../core/identity/user-display';
import type { CurrentUser } from '../../core/models/identity.model';
import type { ThemeId } from '../../core/theme/theme.constants';
import { NotificationHubService } from '../../core/notifications/notification-hub.service';
import { NotificationSoundService } from '../../core/notifications/notification-sound.service';
import { NotificationsService } from '../../core/notifications/notifications.service';
import { ChatHubService } from '../../core/chat/chat-hub.service';
import { ChatSoundService } from '../../core/chat/chat-sound.service';
import { ChatService } from '../../core/chat/chat.service';
import { CHAT_PERMISSIONS } from '../../core/chat/chat-permissions';
import { ChatStateService } from '../../core/chat/chat-state.service';
import { ToastService } from '../../core/ui/toast.service';
import { NotificationDropdownComponent } from '../notifications/notification-dropdown.component';
import { ChatDockComponent } from '../chat/chat-dock/chat-dock.component';
import { PrintPreviewDialogComponent } from '../../core/print-export/components/print-preview-dialog/print-preview-dialog.component';
import { TimesheetTimerFloatComponent } from '../projects/timesheet-timer-float/timesheet-timer-float.component';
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
    PrintPreviewDialogComponent,
    ChatDockComponent,
    TimesheetTimerFloatComponent,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly themeSvc = inject(ThemeService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notificationHub = inject(NotificationHubService);
  private readonly notificationSound = inject(NotificationSoundService);
  private readonly notifications = inject(NotificationsService);
  private readonly chatHub = inject(ChatHubService);
  private readonly chatSound = inject(ChatSoundService);
  private readonly chat = inject(ChatService);
  private readonly chatState = inject(ChatStateService);
  protected readonly toast = inject(ToastService);

  protected readonly unreadNotifications = this.notifications.unreadCount;
  protected readonly unreadMessages = this.chat.unreadCount;
  protected readonly showNotifications = signal(false);

  protected readonly sections = SHELL_NAV_SECTIONS;
  protected readonly user = this.auth.user;
  protected readonly lang = this.i18n.lang;
  protected readonly theme = this.themeSvc.theme;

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
      const id = findSectionIdForUrl(this.router.url);
      if (id) {
        this.expandSection(id);
      }
    });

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

  protected setTheme(id: ThemeId): void {
    this.themeSvc.setTheme(id);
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
    if (this.chatState.showPanel()) {
      this.chatState.closePanel();
      return;
    }
    this.chatState.openPanel('all');
    this.loadChatContacts();
    this.chat.refreshUnreadCount().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  private loadChatContacts(): void {
    this.chatState.contactsLoading.set(true);
    this.chat
      .listContacts({
        pageNumber: 1,
        pageSize: 20,
        search: this.chatState.search(),
      })
      .pipe(
        finalize(() => this.chatState.contactsLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.chatState.mergeContacts(result.items ?? [], 1, result.totalCount ?? 0, false);
        },
      });
  }

  protected canShowChat(): boolean {
    void this.auth.user();
    return this.auth.hasPermission(CHAT_PERMISSIONS.view) || this.auth.tokenHasPermission(CHAT_PERMISSIONS.view);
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
