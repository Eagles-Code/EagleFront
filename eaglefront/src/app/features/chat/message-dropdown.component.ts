import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { localizedPersonName } from '../../core/identity/user-display';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { ChatConversation } from '../../core/chat/chat.model';
import { ChatConversationLauncherService } from '../../core/chat/chat-conversation-launcher.service';
import { ChatService } from '../../core/chat/chat.service';

@Component({
  selector: 'app-message-dropdown',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './message-dropdown.component.html',
  styleUrl: './message-dropdown.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'message-dropdown-host',
    '(document:keydown.escape)': 'onEscape()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class MessageDropdownComponent {
  private readonly chat = inject(ChatService);
  private readonly launcher = inject(ChatConversationLauncherService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  readonly open = input.required<boolean>();
  readonly closed = output<void>();

  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly rows = signal<ChatConversation[]>([]);

  constructor() {
    effect(() => {
      if (this.open()) {
        this.load();
      }
    });
  }

  protected nameFor(row: ChatConversation): string {
    return localizedPersonName(this.i18n.lang(), {
      ar: row.otherParticipant.fullNameAr,
      en: row.otherParticipant.fullNameEn,
      fallback: row.otherParticipant.userName,
    });
  }

  protected openConversation(row: ChatConversation): void {
    this.launcher.open(row);
    this.closed.emit();
  }

  protected markAllRead(): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.chat
      .markAllRead()
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load() });
  }

  protected onEscape(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.open()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && !this.host.nativeElement.contains(target)) {
      this.closed.emit();
    }
  }

  private load(): void {
    this.loading.set(true);
    this.chat
      .topConversations()
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (rows) => this.rows.set(rows) });
  }
}
