export interface AiConversationSummary {
  publicId: string;
  title: string;
  updatedAt: string | null;
  lastMessagePreview: string | null;
}

export interface AiMessage {
  publicId: string;
  conversationPublicId: string;
  role: 'user' | 'assistant' | 'tool' | 'system';
  content: string;
  toolCallsJson: string | null;
  toolResultsJson: string | null;
  createdAt: string;
}

export interface AiStreamHandlers {
  onToken?: (text: string) => void;
  onToolStart?: (tool: string) => void;
  onToolEnd?: (tool: string) => void;
  onNavigate?: (payload: { path: string; labelAr?: string | null; labelEn?: string | null }) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
}
