import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  ViewChild,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, Router } from '@angular/router';
import { AiAssistantService } from '../../../core/ai-assistant/ai-assistant.service';
import { AiAssistantStreamService } from '../../../core/ai-assistant/ai-assistant-stream.service';
import type { AiNavigationMatch } from '../../../core/ai-assistant/ai-navigation.resolver';
import type { AiConversationSummary, AiMessage } from '../../../core/ai-assistant/ai-assistant.model';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

interface ChatLine {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  streaming?: boolean;
}

@Component({
  selector: 'app-ai-assistant-chat',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './ai-assistant-chat.component.html',
  styleUrl: './ai-assistant-chat.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiAssistantChatComponent implements OnInit {
  readonly embedded = input(false);
  readonly dockAnchor = input<'left' | 'right'>('left');
  readonly closed = output<void>();

  private readonly api = inject(AiAssistantService);
  private readonly stream = inject(AiAssistantStreamService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  @ViewChild('scrollHost') private scrollHost?: ElementRef<HTMLElement>;
  @ViewChild('composerInput') private composerInput?: ElementRef<HTMLTextAreaElement>;

  protected readonly conversations = signal<AiConversationSummary[]>([]);
  protected readonly activeConversationId = signal<string | null>(null);
  protected readonly lines = signal<ChatLine[]>([]);
  protected readonly composer = signal('');
  protected readonly loading = signal(false);
  protected readonly streaming = signal(false);
  protected readonly toolStatus = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  private abortController: AbortController | null = null;
  private loadingConversationId: string | null = null;
  private navigationHandled = false;

  constructor() {
    effect(() => {
      const id = this.activeConversationId();
      if (id) {
        this.loadMessages(id);
      }
    });

    effect(() => {
      const lines = this.lines();
      if (lines.length > 0) {
        this.scrollToBottom();
      }
    });
  }

  ngOnInit(): void {
    this.loadConversations(true);
  }

  protected onComposerInput(event: Event): void {
    this.composer.set((event.target as HTMLTextAreaElement).value);
  }

  protected loadConversations(selectFirst = false): void {
    this.api
      .listConversations()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.conversations.set(page.items);
          if (selectFirst) {
            if (page.items.length > 0) {
              this.activeConversationId.set(page.items[0]!.publicId);
            } else {
              this.startNewConversation();
            }
          }
        },
        error: () => this.error.set(this.i18n.translate('aiAssistant.loadError')),
      });
  }

  protected selectConversation(id: string): void {
    this.activeConversationId.set(id);
  }

  protected startNewConversation(): void {
    this.api
      .createConversation()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (id) => {
          this.activeConversationId.set(id);
          this.lines.set([]);
          this.loadConversations();
        },
      });
  }

  protected deleteActiveConversation(): void {
    const id = this.activeConversationId();
    if (!id || !confirm(this.i18n.translate('aiAssistant.confirmDelete'))) {
      return;
    }
    this.api
      .deleteConversation(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.startNewConversation();
          this.loadConversations();
        },
      });
  }

  protected async send(): Promise<void> {
    const text = this.composer().trim();
    const conversationId = this.activeConversationId();
    if (!text || !conversationId || this.streaming()) {
      return;
    }

    this.error.set(null);
    this.composer.set('');
    this.navigationHandled = false;

    this.lines.update((items) => [...items, { id: crypto.randomUUID(), role: 'user', content: text }]);
    this.lines.update((items) => [
      ...items,
      { id: crypto.randomUUID(), role: 'assistant', content: '', streaming: true },
    ]);
    this.streaming.set(true);
    this.scrollToBottom();

    this.abortController?.abort();
    this.abortController = new AbortController();

    let assistantIndex = this.lines().length - 1;
    let streamCompleted = false;

    const finishOnce = (): void => {
      if (streamCompleted) {
        return;
      }

      streamCompleted = true;
      this.finishStreaming(assistantIndex);
    };

    try {
      await this.stream.streamMessage(
        conversationId,
        text,
        {
          onToken: (chunk) => {
            this.lines.update((items) => {
              const copy = [...items];
              const line = copy[assistantIndex];
              if (line) {
                copy[assistantIndex] = { ...line, content: line.content + chunk };
              }
              return copy;
            });
            this.scrollToBottom();
          },
          onToolStart: () => {
            this.toolStatus.set(this.i18n.translate('aiAssistant.toolRunning'));
          },
          onToolEnd: () => this.toolStatus.set(null),
          onNavigate: (payload) => {
            this.performNavigation({
              path: payload.path,
              labelAr: payload.labelAr ?? '',
              labelEn: payload.labelEn ?? '',
            });
          },
          onError: () => {
            this.error.set(this.i18n.translate('aiAssistant.streamError'));
            finishOnce();
          },
          onDone: () => finishOnce(),
        },
        this.abortController.signal,
      );
    } finally {
      finishOnce();
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void this.send();
    }
  }

  protected formatContent(content: string): string {
    let html = content
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/(\/app\/[\w\-/]+)/g, '')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');
    return html;
  }

  private performNavigation(match: AiNavigationMatch): void {
    if (this.navigationHandled) {
      return;
    }

    this.navigationHandled = true;
    const page = this.i18n.lang() === 'ar' ? match.labelAr || match.labelEn : match.labelEn || match.labelAr;
    if (page) {
      this.toolStatus.set(this.i18n.translate('aiAssistant.navigating', { page }));
    }

    void this.router.navigateByUrl(match.path).then((ok) => {
      this.toolStatus.set(null);
      if (ok && this.embedded()) {
        this.closed.emit();
      }
    });
  }

  private finishStreaming(assistantIndex: number): void {
    this.navigationHandled = false;
    this.streaming.set(false);
    this.toolStatus.set(null);
    this.lines.update((items) => {
      const copy = [...items];
      const line = copy[assistantIndex];
      if (line) {
        copy[assistantIndex] = { ...line, streaming: false };
      }
      return copy;
    });
    this.loadConversations();
  }

  private loadMessages(conversationId: string): void {
    if (this.streaming()) {
      return;
    }

    const switchingConversation = this.loadingConversationId !== conversationId;
    if (switchingConversation) {
      this.lines.set([]);
      this.loading.set(true);
      this.loadingConversationId = conversationId;
    }

    this.api
      .listMessages(conversationId, 1, 200)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          if (this.activeConversationId() !== conversationId || this.streaming()) {
            return;
          }

          const mapped: ChatLine[] = page.items
            .filter((m: AiMessage) => m.role === 'user' || m.role === 'assistant')
            .map((m: AiMessage) => ({
              id: m.publicId,
              role: m.role as 'user' | 'assistant',
              content: m.content,
            }));
          this.lines.set(mapped);
          this.loading.set(false);
          this.scrollToBottom();
        },
        error: () => {
          if (this.activeConversationId() === conversationId) {
            this.loading.set(false);
          }
        },
      });
  }

  private scrollToBottom(): void {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = this.scrollHost?.nativeElement;
        if (el) {
          el.scrollTop = el.scrollHeight;
        }
      });
    });
  }
}
