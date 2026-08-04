import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AiAssistantChatComponent } from '../ai-assistant-chat/ai-assistant-chat.component';

@Component({
  selector: 'app-ai-assistant-dock',
  imports: [AiAssistantChatComponent, TranslatePipe],
  templateUrl: './ai-assistant-dock.component.html',
  styleUrl: './ai-assistant-dock.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiAssistantDockComponent {
  protected readonly i18n = inject(I18nService);
  readonly open = signal(false);

  toggle(): void {
    this.open.update((v) => !v);
  }

  close(): void {
    this.open.set(false);
  }
}
