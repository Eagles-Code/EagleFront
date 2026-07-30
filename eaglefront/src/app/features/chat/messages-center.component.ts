import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { localizedPersonName } from '../../core/identity/user-display';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ChatConversation, ChatConversationStatus } from '../../core/chat/chat.model';
import { ChatConversationLauncherService } from '../../core/chat/chat-conversation-launcher.service';
import { ChatService } from '../../core/chat/chat.service';

@Component({
  selector: 'app-messages-center',
  imports: [TranslatePipe],
  templateUrl: './messages-center.component.html',
  styleUrl: './messages-center.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessagesCenterComponent {
  private readonly chat = inject(ChatService);
  private readonly launcher = inject(ChatConversationLauncherService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly status = signal<ChatConversationStatus>('All');
  protected readonly rows = signal<ChatConversation[]>([]);
  protected readonly loading = signal(false);
  protected readonly busyId = signal<string | null>(null);
  protected readonly bulkBusy = signal(false);

  constructor() {
    afterNextRender(() => this.load());
  }

  protected nameFor(row: ChatConversation): string {
    return localizedPersonName(this.i18n.lang(), {
      ar: row.otherParticipant.fullNameAr,
      en: row.otherParticipant.fullNameEn,
      fallback: row.otherParticipant.userName,
    });
  }

  protected changeStatus(value: string): void {
    this.status.set(value as ChatConversationStatus);
    this.load();
  }

  protected open(row: ChatConversation): void {
    this.launcher.open(row);
  }

  protected delete(row: ChatConversation, event: Event): void {
    event.stopPropagation();
    if (this.busyId() || !globalThis.confirm(this.i18n.translate('chat.confirmDelete'))) {
      return;
    }
    this.busyId.set(row.publicId);
    this.chat
      .deleteConversation(row.publicId)
      .pipe(finalize(() => this.busyId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load() });
  }

  protected markAllRead(): void {
    if (this.bulkBusy()) {
      return;
    }
    this.bulkBusy.set(true);
    this.chat
      .markAllRead()
      .pipe(finalize(() => this.bulkBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load() });
  }

  protected deleteAll(): void {
    if (this.bulkBusy() || !globalThis.confirm(this.i18n.translate('chat.confirmDeleteAll'))) {
      return;
    }
    this.bulkBusy.set(true);
    this.chat
      .deleteAllConversations()
      .pipe(finalize(() => this.bulkBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load() });
  }

  private load(): void {
    this.loading.set(true);
    this.chat
      .listConversations({ status: this.status(), pageSize: 100 })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (page) => this.rows.set(page.items ?? []) });
  }
}
