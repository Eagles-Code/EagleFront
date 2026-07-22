import type { Router } from '@angular/router';
import type { Observable } from 'rxjs';
import { notificationRouteFor } from './notification-reference.util';
import type { UserNotificationDto } from './notifications.service';

export interface NotificationOpenDeps {
  router: Router;
  markRead: (publicId: string) => Observable<void>;
}

export function openNotification(
  n: UserNotificationDto,
  deps: NotificationOpenDeps,
  options?: { onMarkedRead?: () => void },
): void {
  if (!n.isRead) {
    deps.markRead(n.publicId).subscribe({
      next: () => options?.onMarkedRead?.(),
    });
  }

  const route = notificationRouteFor(n);
  if (route) {
    void deps.router.navigate(route);
  }
}
