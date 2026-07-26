import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
} from '@angular/core';
import type { ChatContact, ContactFilter } from '../../../core/chat/chat.model';
import { ChatStateService } from '../../../core/chat/chat-state.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-online-users-panel',
  imports: [TranslatePipe],
  templateUrl: './online-users-panel.component.html',
  styleUrl: './online-users-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnlineUsersPanelComponent {
  protected readonly state = inject(ChatStateService);
  protected readonly i18n = inject(I18nService);

  readonly filter = input.required<ContactFilter>();
  readonly search = input.required<string>();
  readonly contacts = input.required<ChatContact[]>();
  readonly loading = input.required<boolean>();

  readonly filterChange = output<ContactFilter>();
  readonly searchChange = output<string>();
  readonly contactSelected = output<ChatContact>();
  readonly closed = output<void>();
  readonly scrolledNearEnd = output<void>();

  protected onSearchInput(value: string): void {
    this.searchChange.emit(value);
  }

  protected onListScroll(event: Event): void {
    const el = event.target as HTMLElement;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) {
      this.scrolledNearEnd.emit();
    }
  }

  protected isOnline(contact: ChatContact): boolean {
    return this.state.isOnline(contact);
  }

  protected displayName(contact: ChatContact): string {
    return this.state.contactDisplayName(contact);
  }

  protected initials(contact: ChatContact): string {
    return this.state.contactInitials(contact);
  }

  protected lastSeenLabel(contact: ChatContact): string {
    if (this.isOnline(contact)) {
      return '';
    }
    if (!contact.lastLoginAt) {
      return this.i18n.translate('chat.offline');
    }
    const date = new Date(contact.lastLoginAt);
    if (Number.isNaN(date.getTime())) {
      return this.i18n.translate('chat.offline');
    }
    return this.i18n.translate('chat.lastSeen', {
      time: date.toLocaleString(this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-GB'),
    });
  }
}
