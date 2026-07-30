import { Injectable, inject } from '@angular/core';
import { finalize } from 'rxjs/operators';
import type { ChatConversation } from './chat.model';
import { ChatService } from './chat.service';
import { ChatStateService } from './chat-state.service';

@Injectable({ providedIn: 'root' })
export class ChatConversationLauncherService {
  private readonly chat = inject(ChatService);
  private readonly state = inject(ChatStateService);

  open(conversation: ChatConversation): void {
    const contact = conversation.otherParticipant;
    this.state.openPopup(contact);
    this.state.closePanel();
    this.state.updatePopup(contact.publicId, {
      conversationPublicId: conversation.publicId,
      loading: true,
    });

    this.chat
      .listMessages(conversation.publicId)
      .pipe(finalize(() => this.state.updatePopup(contact.publicId, { loading: false })))
      .subscribe({
        next: (page) => {
          this.state.updatePopup(contact.publicId, {
            messages: [...(page.items ?? [])],
          });
          this.chat.markRead(conversation.publicId).subscribe();
        },
      });
  }
}
