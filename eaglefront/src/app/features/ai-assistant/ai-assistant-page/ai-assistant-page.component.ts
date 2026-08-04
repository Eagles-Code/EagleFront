import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AiAssistantChatComponent } from '../ai-assistant-chat/ai-assistant-chat.component';

@Component({
  selector: 'app-ai-assistant-page',
  imports: [AiAssistantChatComponent],
  template: `<div class="ai-page"><app-ai-assistant-chat /></div>`,
  styles: `
    :host {
      display: block;
      height: calc(100vh - 120px);
      min-height: 0;
    }
    .ai-page {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      padding: 16px;
      box-sizing: border-box;
    }
    .ai-page app-ai-assistant-chat {
      display: flex;
      flex: 1 1 auto;
      min-height: 0;
      height: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiAssistantPageComponent {}
