import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

export interface NotificationReceivedPayload {
  publicId: string;
  type: number;
  titleAr: string;
  titleEn: string;
  messageAr?: string | null;
  messageEn?: string | null;
  performedByUserName?: string | null;
  performedByUserNameAr?: string | null;
  performedByUserNameEn?: string | null;
  performedByUserId?: number | null;
  createdAt?: string | null;
}

@Injectable({ providedIn: 'root' })
export class NotificationEventsService {
  private readonly receivedSubject = new Subject<NotificationReceivedPayload | void>();
  readonly notificationReceived$ = this.receivedSubject.asObservable();

  emitReceived(payload?: NotificationReceivedPayload): void {
    this.receivedSubject.next(payload ?? undefined);
  }
}
