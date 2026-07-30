export type ContactFilter = 'online' | 'all';

export interface ChatContact {
  userId: number;
  publicId: string;
  userName: string;
  fullNameAr: string;
  fullNameEn: string;
  email: string;
  lastLoginAt: string | null;
}

export interface ChatMessage {
  publicId: string;
  conversationPublicId: string;
  senderUserId: number;
  senderPublicId: string;
  senderNameAr: string;
  senderNameEn: string;
  body: string;
  sentAt: string;
  readAt: string | null;
}

export type ChatConversationStatus = 'All' | 'Read' | 'Unread';

export interface ChatConversation {
  publicId: string;
  otherParticipant: ChatContact;
  lastMessageBody: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  hasUnread: boolean;
}

export interface ChatPopupState {
  contact: ChatContact;
  conversationPublicId: string | null;
  messages: ChatMessage[];
  loading: boolean;
  sending: boolean;
  composerText: string;
  minimized: boolean;
}

export interface MessageReceivedPayload {
  conversationPublicId: string;
  messagePublicId: string;
  senderUserId: number;
  senderPublicId: string;
  senderNameAr: string;
  senderNameEn: string;
  body: string;
  sentAt: string;
}
