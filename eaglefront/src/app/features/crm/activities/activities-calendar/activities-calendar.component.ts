import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CrmActivitiesService } from '../../../../core/crm/crm-activities.service';
import type { CrmActivityListItemDto } from '../../../../core/crm/crm-activity.model';
import { CRM_ACTIVITY_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { activityTypeBadgeClass, activityTypeLabel, formatCrmDate, upcomingActivityCardClass } from '../../crm.util';

@Component({
  selector: 'app-activities-calendar',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './activities-calendar.component.html',
  styleUrl: './activities-calendar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivitiesCalendarComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly activitiesApi = inject(CrmActivitiesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly items = signal<CrmActivityListItemDto[]>([]);
  protected readonly upcoming = signal<CrmActivityListItemDto[]>([]);
  protected readonly viewMonth = signal(new Date());

  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly monthLabel = computed(() => {
    const d = this.viewMonth();
    return d.toLocaleDateString(this.lang() === 'ar' ? 'ar-SA' : 'en-GB', { month: 'long', year: 'numeric' });
  });

  protected readonly calendarDays = computed(() => {
    const view = this.viewMonth();
    const year = view.getFullYear();
    const month = view.getMonth();
    const first = new Date(year, month, 1);
    const last = new Date(year, month + 1, 0);
    const startPad = first.getDay();
    const days: { date: Date; inMonth: boolean; isToday: boolean; activities: CrmActivityListItemDto[] }[] = [];

    const todayKey = new Date().toDateString();
    for (let i = 0; i < startPad; i++) {
      const d = new Date(year, month, i - startPad + 1);
      days.push({ date: d, inMonth: false, isToday: d.toDateString() === todayKey, activities: this.activitiesForDay(d) });
    }
    for (let day = 1; day <= last.getDate(); day++) {
      const d = new Date(year, month, day);
      days.push({ date: d, inMonth: true, isToday: d.toDateString() === todayKey, activities: this.activitiesForDay(d) });
    }
    while (days.length % 7 !== 0) {
      const d = new Date(year, month + 1, days.length - last.getDate() - startPad + 1);
      days.push({ date: d, inMonth: false, isToday: d.toDateString() === todayKey, activities: this.activitiesForDay(d) });
    }
    return days;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('crm.activities.noPermission'), 'activities-calendar-perm-0');
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    const p = CRM_ACTIVITY_PERMISSIONS.view;
    return this.auth.hasPermission(p) || this.auth.tokenHasPermission(p);
  }

  protected typeLabel(type: number): string {
    return activityTypeLabel(type, this.i18n);
  }

  protected typeClass(type: number): string {
    return activityTypeBadgeClass(type);
  }

  protected upcomingClass(type: number): string {
    return upcomingActivityCardClass(type);
  }

  protected weekdayLabels(): string[] {
    const base = this.lang() === 'ar' ? 'ar-SA' : 'en-GB';
    const formatter = new Intl.DateTimeFormat(base, { weekday: 'short' });
    const sunday = new Date(2023, 9, 1);
    return Array.from({ length: 7 }, (_, i) => formatter.format(new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i)));
  }

  protected dateLabel(value: string | null): string {
    return formatCrmDate(value, this.lang());
  }

  protected prevMonth(): void {
    const d = this.viewMonth();
    this.viewMonth.set(new Date(d.getFullYear(), d.getMonth() - 1, 1));
    this.load();
  }

  protected nextMonth(): void {
    const d = this.viewMonth();
    this.viewMonth.set(new Date(d.getFullYear(), d.getMonth() + 1, 1));
    this.load();
  }

  protected today(): void {
    this.viewMonth.set(new Date());
    this.load();
  }

  private activitiesForDay(date: Date): CrmActivityListItemDto[] {
    const key = date.toDateString();
    return this.items().filter((a) => a.dueDate && new Date(a.dueDate).toDateString() === key);
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    const view = this.viewMonth();
    const from = new Date(view.getFullYear(), view.getMonth(), 1);
    const to = new Date(view.getFullYear(), view.getMonth() + 1, 0, 23, 59, 59);
    this.loading.set(true);
    this.activitiesApi
      .listCalendar({ fromUtc: from.toISOString(), toUtc: to.toISOString() })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (rows) => this.items.set(rows),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });

    this.activitiesApi
      .listUpcoming(8)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (rows) => this.upcoming.set(rows), error: () => this.upcoming.set([]) });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('crm.activities.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
