import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { CHAT_PERMISSIONS } from '../../../core/chat/chat-permissions';
import { ChatService } from '../../../core/chat/chat.service';
import { ChatStateService } from '../../../core/chat/chat-state.service';
import type { ChatContact, ContactFilter } from '../../../core/chat/chat.model';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { ChatPopupComponent } from '../chat-popup/chat-popup.component';
import { ChatTabComponent } from '../chat-tab/chat-tab.component';
import { OnlineUsersBarComponent } from '../online-users-bar/online-users-bar.component';
import { OnlineUsersPanelComponent } from '../online-users-panel/online-users-panel.component';

@Component({
  selector: 'app-chat-dock',
  imports: [TranslatePipe, OnlineUsersBarComponent, OnlineUsersPanelComponent, ChatPopupComponent, ChatTabComponent],
  templateUrl: './chat-dock.component.html',
  styleUrl: './chat-dock.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class ChatDockComponent {
  private readonly auth = inject(AuthService);
  private readonly chat = inject(ChatService);
  protected readonly state = inject(ChatStateService);
  protected readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);

  protected visible(): boolean {
    return this.auth.hasPermission(CHAT_PERMISSIONS.view) || this.auth.tokenHasPermission(CHAT_PERMISSIONS.view);
  }

  protected onBarClick(): void {
    const opening = !this.state.showPanel();
    this.state.togglePanel();
    if (opening) {
      this.loadContacts(false);
    }
  }

  protected onFilterChange(filter: ContactFilter): void {
    this.state.filter.set(filter);
    if (this.state.contacts().length === 0) {
      this.loadContacts(false);
    }
  }

  protected onSearchChange(value: string): void {
    this.state.search.set(value);
    this.loadContacts(false);
  }

  protected onPanelScroll(): void {
    if (this.state.filter() !== 'all') {
      return;
    }
    const total = this.state.contactsTotal();
    const loaded = this.state.contacts().length;
    if (loaded >= total || this.state.contactsLoading()) {
      return;
    }
    this.loadContacts(true);
  }

  protected onSelectContact(contact: ChatContact): void {
    this.state.openPopup(contact);
    this.state.closePanel();
    this.chat
      .getOrCreateConversation(contact.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (conversationPublicId) => {
          if (!conversationPublicId) {
            this.state.updatePopup(contact.publicId, { loading: false });
            return;
          }
          this.state.updatePopup(contact.publicId, { conversationPublicId, loading: true });
          this.chat
            .listMessages(conversationPublicId)
            .pipe(
              finalize(() => this.state.updatePopup(contact.publicId, { loading: false })),
              takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
              next: (page) => {
                this.state.updatePopup(contact.publicId, {
                  messages: [...(page.items ?? [])],
                });
                this.chat.markRead(conversationPublicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
              },
            });
        },
        error: () => {
          this.state.updatePopup(contact.publicId, { loading: false });
        },
      });
  }

  protected onClosePanel(): void {
    this.state.closePanel();
  }

  protected onClosePopup(contactPublicId: string): void {
    this.state.closePopup(contactPublicId);
  }

  protected onMinimizePopup(contactPublicId: string): void {
    this.state.minimizePopup(contactPublicId);
  }

  protected onTabSelect(contactPublicId: string): void {
    const popup = this.state.openPopups().find((p) => p.contact.publicId === contactPublicId);
    if (!popup) {
      return;
    }
    if (popup.minimized) {
      this.state.expandPopup(contactPublicId);
    } else {
      this.state.ensureExpandedVisible(contactPublicId);
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.state.showPanel()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && this.host.nativeElement.contains(target)) {
      return;
    }
    if (target instanceof Element && target.closest('[data-chat-toolbar-trigger]')) {
      return;
    }
    this.state.closePanel();
  }

  protected onEscape(): void {
    if (this.state.showPanel()) {
      this.state.closePanel();
    }
  }

  openFromToolbar(): void {
    this.state.openPanel('all');
    this.loadContacts(false);
  }

  private loadContacts(append: boolean): void {
    const page = append ? this.state.contactsPage() + 1 : 1;
    this.state.contactsLoading.set(true);
    this.chat
      .listContacts({
        pageNumber: page,
        pageSize: 20,
        search: this.state.search(),
      })
      .pipe(
        finalize(() => this.state.contactsLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.state.mergeContacts(result.items ?? [], page, result.totalCount ?? 0, append);
        },
      });
  }
}
