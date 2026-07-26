import { computed, Injectable, inject, signal } from '@angular/core';
import { localizedPersonName } from '../identity/user-display';
import { I18nService } from '../i18n/i18n.service';
import type { ChatContact, ChatMessage, ChatPopupState, ContactFilter } from './chat.model';

const MAX_VISIBLE_WINDOWS = 3;

@Injectable({ providedIn: 'root' })
export class ChatStateService {
  private readonly i18n = inject(I18nService);

  readonly showPanel = signal(false);
  readonly filter = signal<ContactFilter>('online');
  readonly search = signal('');
  readonly contacts = signal<ChatContact[]>([]);
  readonly contactsLoading = signal(false);
  readonly contactsPage = signal(1);
  readonly contactsTotal = signal(0);
  readonly onlineUserIds = signal<ReadonlySet<number>>(new Set());
  readonly openPopups = signal<ChatPopupState[]>([]);
  readonly windowScrollIndex = signal(0);

  readonly expandedPopups = computed(() => this.openPopups().filter((p) => !p.minimized));

  readonly visibleExpandedPopups = computed(() => {
    const expanded = this.expandedPopups();
    const start = this.windowScrollIndex();
    return expanded.slice(start, start + MAX_VISIBLE_WINDOWS);
  });

  readonly canScrollWindowsPrev = computed(() => this.windowScrollIndex() > 0);

  readonly canScrollWindowsNext = computed(() => {
    const expanded = this.expandedPopups();
    return this.windowScrollIndex() + MAX_VISIBLE_WINDOWS < expanded.length;
  });

  readonly onlineCount = computed(() => {
    const online = this.onlineUserIds();
    return online.size > 0 ? Math.max(0, online.size - 1) : 0;
  });

  readonly filteredContacts = computed(() => {
    const online = this.onlineUserIds();
    let list = this.contacts();

    if (this.filter() === 'online') {
      list = list.filter((c) => online.has(c.userId));
    }

    const q = this.search().trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.fullNameAr.toLowerCase().includes(q) ||
          c.fullNameEn.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.userName.toLowerCase().includes(q),
      );
    }

    return [...list].sort((a, b) => {
      const aOnline = online.has(a.userId);
      const bOnline = online.has(b.userId);
      if (aOnline !== bOnline) {
        return aOnline ? -1 : 1;
      }
      return this.contactDisplayName(a).localeCompare(this.contactDisplayName(b));
    });
  });

  contactDisplayName(contact: ChatContact): string {
    return localizedPersonName(this.i18n.lang(), {
      ar: contact.fullNameAr,
      en: contact.fullNameEn,
      fallback: contact.userName,
    });
  }

  contactInitials(contact: ChatContact): string {
    const name = this.contactDisplayName(contact).trim();
    if (!name) {
      return '?';
    }
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return parts[0]!.slice(0, 2).toUpperCase();
    }
    return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
  }

  isOnline(contact: ChatContact): boolean {
    return this.onlineUserIds().has(contact.userId);
  }

  setPresenceSnapshot(userIds: number[]): void {
    this.onlineUserIds.set(new Set(userIds));
  }

  markUserOnline(userId: number): void {
    const next = new Set(this.onlineUserIds());
    next.add(userId);
    this.onlineUserIds.set(next);
  }

  markUserOffline(userId: number): void {
    const next = new Set(this.onlineUserIds());
    next.delete(userId);
    this.onlineUserIds.set(next);
  }

  mergeContacts(items: ChatContact[], page: number, totalCount: number, append: boolean): void {
    if (append) {
      const existing = new Map(this.contacts().map((c) => [c.publicId, c]));
      for (const item of items) {
        existing.set(item.publicId, item);
      }
      this.contacts.set([...existing.values()]);
    } else {
      this.contacts.set(items);
    }
    this.contactsPage.set(page);
    this.contactsTotal.set(totalCount);
  }

  togglePanel(): void {
    this.showPanel.update((v) => !v);
  }

  openPanel(filter: ContactFilter = 'online'): void {
    this.filter.set(filter);
    this.showPanel.set(true);
  }

  closePanel(): void {
    this.showPanel.set(false);
  }

  openPopup(contact: ChatContact): void {
    const popups = this.openPopups();
    const existing = popups.find((p) => p.contact.publicId === contact.publicId);
    if (existing) {
      this.updatePopup(contact.publicId, { minimized: false });
      this.ensureExpandedVisible(contact.publicId);
      return;
    }

    const next: ChatPopupState = {
      contact,
      conversationPublicId: null,
      messages: [],
      loading: true,
      sending: false,
      composerText: '',
      minimized: false,
    };

    this.openPopups.set([...popups, next]);
    this.ensureExpandedVisible(contact.publicId);
  }

  expandPopup(contactPublicId: string): void {
    this.updatePopup(contactPublicId, { minimized: false });
    this.ensureExpandedVisible(contactPublicId);
  }

  minimizePopup(contactPublicId: string): void {
    this.updatePopup(contactPublicId, { minimized: true });
    const maxScroll = Math.max(0, this.expandedPopups().length - MAX_VISIBLE_WINDOWS);
    if (this.windowScrollIndex() > maxScroll) {
      this.windowScrollIndex.set(maxScroll);
    }
  }

  closePopup(contactPublicId: string): void {
    const popup = this.openPopups().find((p) => p.contact.publicId === contactPublicId);
    const wasExpanded = popup !== undefined && !popup.minimized;
    this.openPopups.update((popups) => popups.filter((p) => p.contact.publicId !== contactPublicId));
    if (wasExpanded) {
      const maxScroll = Math.max(0, this.expandedPopups().length - MAX_VISIBLE_WINDOWS);
      if (this.windowScrollIndex() > maxScroll) {
        this.windowScrollIndex.set(maxScroll);
      }
    }
  }

  scrollWindowsPrev(): void {
    if (this.canScrollWindowsPrev()) {
      this.windowScrollIndex.update((i) => i - 1);
    }
  }

  scrollWindowsNext(): void {
    if (this.canScrollWindowsNext()) {
      this.windowScrollIndex.update((i) => i + 1);
    }
  }

  updatePopup(contactPublicId: string, patch: Partial<ChatPopupState>): void {
    this.openPopups.update((popups) =>
      popups.map((p) => (p.contact.publicId === contactPublicId ? { ...p, ...patch } : p)),
    );
  }

  appendMessage(conversationPublicId: string, message: ChatMessage): void {
    this.openPopups.update((popups) =>
      popups.map((p) => {
        if (p.conversationPublicId !== conversationPublicId) {
          return p;
        }
        if (p.messages.some((m) => m.publicId === message.publicId)) {
          return p;
        }
        return { ...p, messages: [...p.messages, message] };
      }),
    );
  }

  findPopupByConversation(conversationPublicId: string): ChatPopupState | undefined {
    return this.openPopups().find((p) => p.conversationPublicId === conversationPublicId);
  }

  isPopupActive(contactPublicId: string): boolean {
    const popup = this.openPopups().find((p) => p.contact.publicId === contactPublicId);
    return !!popup && !popup.minimized;
  }

  ensureExpandedVisible(contactPublicId: string): void {
    const expanded = this.expandedPopups();
    const idx = expanded.findIndex((p) => p.contact.publicId === contactPublicId);
    if (idx < 0) {
      return;
    }
    const scroll = this.windowScrollIndex();
    if (idx < scroll) {
      this.windowScrollIndex.set(idx);
    } else if (idx >= scroll + MAX_VISIBLE_WINDOWS) {
      this.windowScrollIndex.set(Math.max(0, idx - MAX_VISIBLE_WINDOWS + 1));
    }
  }
}
