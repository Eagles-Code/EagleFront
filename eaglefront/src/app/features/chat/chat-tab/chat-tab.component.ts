import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import type { ChatPopupState } from '../../../core/chat/chat.model';
import { ChatStateService } from '../../../core/chat/chat-state.service';
import type { LocaleId } from '../../../core/i18n/locale.util';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-chat-tab',
  imports: [TranslatePipe],
  templateUrl: './chat-tab.component.html',
  styleUrl: './chat-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatTabComponent {
  protected readonly state = inject(ChatStateService);

  readonly popup = input.required<ChatPopupState>();
  readonly locale = input<LocaleId>('ar');
  readonly active = input(false);

  readonly selected = output<void>();
  readonly closed = output<void>();

  protected displayName(): string {
    return this.state.contactDisplayName(this.popup().contact);
  }

  protected onTabClick(): void {
    this.selected.emit();
  }

  protected onCloseClick(event: MouseEvent): void {
    event.stopPropagation();
    this.closed.emit();
  }
}
