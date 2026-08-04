import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { HotToastService, type ToastOptions } from '@ngxpert/hot-toast';
import { DEFAULT_TRANSIENT_MESSAGE_MS } from './transient-message.util';

export type ToastShowOptions = ToastOptions<unknown> & {
  body?: string;
};

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly hotToast = inject(HotToastService);
  private readonly platformId = inject(PLATFORM_ID);
  /** Prevents duplicate persistent permission toasts across effect re-runs. */
  private readonly shownPermissionIds = new Set<string>();

  private canShow(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  /** Persistent permission / hint toast — deduped by id, skipped during SSR. */
  showPermissionWarning(message: string, toastId: string, persistent = true): void {
    if (!this.canShow() || this.shownPermissionIds.has(toastId)) {
      return;
    }
    this.shownPermissionIds.add(toastId);
    this.warning(message, {
      id: toastId,
      autoClose: !persistent,
      dismissible: true,
    });
  }

  /** Chat / realtime notifications — title with optional body. */
  show(title: string, body?: string, durationMs = DEFAULT_TRANSIENT_MESSAGE_MS): void {
    if (!this.canShow()) {
      return;
    }
    if (body) {
      this.hotToast.show(title, {
        duration: durationMs,
        dismissible: true,
        group: {
          children: [{ options: { message: body, type: 'blank' } }],
        },
      });
      return;
    }
    this.hotToast.show(title, { duration: durationMs, dismissible: true });
  }

  success(message: string, options?: ToastShowOptions): void {
    if (!this.canShow()) {
      return;
    }
    const { body, id, ...rest } = options ?? {};
    if (body) {
      this.show(message, body, rest.duration ?? DEFAULT_TRANSIENT_MESSAGE_MS);
      return;
    }
    this.hotToast.success(message, {
      duration: DEFAULT_TRANSIENT_MESSAGE_MS,
      dismissible: true,
      ...rest,
      ...(id ? { id } : {}),
    });
  }

  error(message: string, options?: ToastShowOptions): void {
    if (!this.canShow()) {
      return;
    }
    const { body, id, ...rest } = options ?? {};
    if (body) {
      this.hotToast.error(message, {
        duration: rest.duration ?? DEFAULT_TRANSIENT_MESSAGE_MS,
        dismissible: true,
        group: {
          children: [{ options: { message: body, type: 'blank' } }],
        },
        ...rest,
        ...(id ? { id } : {}),
      });
      return;
    }
    this.hotToast.error(message, {
      duration: DEFAULT_TRANSIENT_MESSAGE_MS,
      dismissible: true,
      ...rest,
      ...(id ? { id } : {}),
    });
  }

  warning(message: string, options?: ToastShowOptions): void {
    if (!this.canShow()) {
      return;
    }
    const { body, ...rest } = options ?? {};
    if (body) {
      this.hotToast.warning(message, {
        dismissible: true,
        group: {
          children: [{ options: { message: body, type: 'blank' } }],
        },
        ...rest,
      });
      return;
    }
    this.hotToast.warning(message, {
      dismissible: true,
      ...rest,
    });
  }

  info(message: string, options?: ToastShowOptions): void {
    if (!this.canShow()) {
      return;
    }
    const { body, ...rest } = options ?? {};
    if (body) {
      this.show(message, body, rest.duration ?? DEFAULT_TRANSIENT_MESSAGE_MS);
      return;
    }
    this.hotToast.show(message, {
      duration: DEFAULT_TRANSIENT_MESSAGE_MS,
      dismissible: true,
      ...rest,
    });
  }

  dismiss(id?: string): void {
    if (!this.canShow()) {
      return;
    }
    this.hotToast.close(id);
  }

  /** Closes every visible toast (use before showing a fresh success/error). */
  dismissAll(): void {
    this.dismiss();
  }
}
