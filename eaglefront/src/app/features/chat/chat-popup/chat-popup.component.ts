import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
  effect,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import type { ChatMessage, ChatPopupState } from '../../../core/chat/chat.model';
import { ChatService } from '../../../core/chat/chat.service';
import { ChatStateService } from '../../../core/chat/chat-state.service';
import type { LocaleId } from '../../../core/i18n/locale.util';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-chat-popup',
  imports: [TranslatePipe],
  templateUrl: './chat-popup.component.html',
  styleUrl: './chat-popup.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPopupComponent {
  private readonly auth = inject(AuthService);
  private readonly chat = inject(ChatService);
  protected readonly state = inject(ChatStateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly messagesEl = viewChild<ElementRef<HTMLElement>>('messagesEl');

  readonly popup = input.required<ChatPopupState>();
  readonly locale = input<LocaleId>('ar');
  readonly closed = output<void>();
  readonly minimized = output<void>();

  constructor() {
    effect(() => {
      const popup = this.popup();
      const count = popup.messages.length;
      const lastBody = popup.messages.at(-1)?.body;
      if (count > 0) {
        this.scrollToBottom();
      }
    });
  }

  protected displayName(): string {
    return this.state.contactDisplayName(this.popup().contact);
  }

  protected initials(): string {
    return this.state.contactInitials(this.popup().contact);
  }

  protected isOwnMessage(message: ChatMessage): boolean {
    void this.auth.user();
    const currentPublicId = this.auth.user()?.publicId?.trim().toLowerCase();
    if (!currentPublicId) {
      return false;
    }
    const senderPublicId = message.senderPublicId?.trim().toLowerCase();
    if (!senderPublicId || senderPublicId === '00000000-0000-0000-0000-000000000000') {
      return false;
    }
    return senderPublicId === currentPublicId;
  }

  protected onHeaderDblClick(): void {
    this.minimized.emit();
  }

  protected onComposerKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter') {
      return;
    }
    if (event.ctrlKey) {
      event.preventDefault();
      const el = event.target as HTMLTextAreaElement;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      const text = this.popup().composerText;
      const newText = `${text.slice(0, start)}\n${text.slice(end)}`;
      const newPos = start + 1;
      this.state.updatePopup(this.popup().contact.publicId, { composerText: newText });
      queueMicrotask(() => {
        el.selectionStart = el.selectionEnd = newPos;
      });
      return;
    }
    event.preventDefault();
    this.send();
  }

  protected onComposerInput(value: string): void {
    this.state.updatePopup(this.popup().contact.publicId, { composerText: value });
  }

  protected send(): void {
    const popup = this.popup();
    const text = popup.composerText.trim();
    const conversationPublicId = popup.conversationPublicId;
    if (!text || !conversationPublicId || popup.sending) {
      return;
    }

    this.state.updatePopup(popup.contact.publicId, { sending: true });
    this.chat
      .sendMessage(conversationPublicId, text)
      .pipe(
        finalize(() =>
          this.state.updatePopup(popup.contact.publicId, { sending: false, composerText: '' }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (message) => {
          this.state.appendMessage(conversationPublicId, message);
        },
      });
  }

  private scrollToBottom(): void {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = this.messagesEl()?.nativeElement;
        if (el) {
          el.scrollTop = el.scrollHeight;
        }
      });
    });
  }
}
