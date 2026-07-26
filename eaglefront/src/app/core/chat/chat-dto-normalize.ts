import type { PagedResult } from '../models/api-response.model';
import type { ChatContact, ChatMessage } from './chat.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string): number {
  const v = o[camel] ?? o[pascal];
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v);
}

export function normalizeChatContact(raw: unknown): ChatContact {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    userId: num(o, 'userId', 'UserId'),
    publicId: str(o, 'publicId', 'PublicId'),
    userName: str(o, 'userName', 'UserName'),
    fullNameAr: str(o, 'fullNameAr', 'FullNameAr'),
    fullNameEn: str(o, 'fullNameEn', 'FullNameEn'),
    email: str(o, 'email', 'Email'),
    lastLoginAt: strNull(o, 'lastLoginAt', 'LastLoginAt'),
  };
}

export function normalizeChatMessage(raw: unknown): ChatMessage {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: str(o, 'publicId', 'PublicId'),
    conversationPublicId: str(o, 'conversationPublicId', 'ConversationPublicId'),
    senderUserId: num(o, 'senderUserId', 'SenderUserId'),
    senderPublicId: str(o, 'senderPublicId', 'SenderPublicId'),
    senderNameAr: str(o, 'senderNameAr', 'SenderNameAr'),
    senderNameEn: str(o, 'senderNameEn', 'SenderNameEn'),
    body: str(o, 'body', 'Body'),
    sentAt: str(o, 'sentAt', 'SentAt'),
    readAt: strNull(o, 'readAt', 'ReadAt'),
  };
}

export function normalizePagedChatContacts(raw: unknown): PagedResult<ChatContact> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeChatContact) : [];
  const pageNumber = num(o, 'pageNumber', 'PageNumber') || 1;
  const pageSize = num(o, 'pageSize', 'PageSize') || 20;
  const totalCount = num(o, 'totalCount', 'TotalCount');
  const totalPages = num(o, 'totalPages', 'TotalPages') || 0;
  return { items, pageNumber, pageSize, totalCount, totalPages };
}

export function normalizePagedChatMessages(raw: unknown): PagedResult<ChatMessage> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeChatMessage) : [];
  const pageNumber = num(o, 'pageNumber', 'PageNumber') || 1;
  const pageSize = num(o, 'pageSize', 'PageSize') || 50;
  const totalCount = num(o, 'totalCount', 'TotalCount');
  const totalPages = num(o, 'totalPages', 'TotalPages') || 0;
  return { items, pageNumber, pageSize, totalCount, totalPages };
}

export function normalizeConversationPublicId(raw: unknown): string {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return str(o, 'publicId', 'PublicId');
}
