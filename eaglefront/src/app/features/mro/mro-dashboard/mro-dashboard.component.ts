import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  TeardownOrderStatus,
  type TeardownOrderListItemDto,
} from '../../../core/mro/teardown-order.model';
import { authHasTeardownOrderViewPermission } from '../../../core/mro/teardown-order-permissions';
import { resolveTeardownOrderError } from '../../../core/mro/teardown-order-error.util';
import { TeardownOrdersService } from '../../../core/mro/teardown-orders.service';
import {
  agingBucketForDays,
  daysSinceTeardown,
  flattenPendingTeardownLines,
  formatTeardownDate,
  teardownOrderStatusBadgeClass,
  teardownOrderStatusLabel,
  type AgingBucketKey,
} from '../teardown-order.util';
import { StyleVariantService } from '../../../core/theme/style-variant.service';
import { isModernDashboardStyle } from '../../../core/theme/appearance.util';
import { LumBarChartComponent } from '../../../core/dashboard/luminous/lum-bar-chart.component';
import { LumKpiCardComponent } from '../../../core/dashboard/luminous/lum-kpi-card.component';
import { lumKpiToneByIndex, type LumChartBar, type LumKpiTone } from '../../../core/dashboard/luminous/lum-chart.util';

@Component({
  selector: 'app-mro-dashboard',
  imports: [RouterLink, TranslatePipe, DecimalPipe, LumKpiCardComponent, LumBarChartComponent],
  templateUrl: './mro-dashboard.component.html',
  styleUrls: ['./mro-dashboard.component.scss', '../_mro-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MroDashboardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(TeardownOrdersService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly styleVariant = inject(StyleVariantService);

  protected readonly loading = signal(true);
  protected readonly openOrdersCount = signal(0);
  protected readonly closedTodayCount = signal(0);
  protected readonly avgAgingDays = signal(0);
  protected readonly recentRows = signal<TeardownOrderListItemDto[]>([]);
  protected readonly agingBuckets = signal<Record<AgingBucketKey, number>>({
    '0-5': 0,
    '6-10': 0,
    '11-20': 0,
    '21-30': 0,
    '30+': 0,
  });

  protected readonly agingMax = computed(() => {
    const b = this.agingBuckets();
    return Math.max(1, ...Object.values(b));
  });

  protected readonly bucketKeys: AgingBucketKey[] = ['0-5', '6-10', '11-20', '21-30', '30+'];
  protected readonly isLuminous = computed(() => isModernDashboardStyle(this.styleVariant.variant()));

  protected lumKpiTone(index: number): LumKpiTone {
    return lumKpiToneByIndex(index);
  }

  protected agingBars(): LumChartBar[] {
    const buckets = this.agingBuckets();
    return this.bucketKeys.map((key) => ({
      label: this.bucketLabel(key),
      value: buckets[key],
    }));
  }

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('mroDashboard.noPermission'), 'mro-dashboard-perm-0');
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasTeardownOrderViewPermission(this.auth);
  }

  protected localizedName(nameAr: string, nameEn: string): string {
    return this.i18n.lang() === 'en' ? nameEn || nameAr : nameAr || nameEn;
  }

  protected statusLabel = (s: TeardownOrderListItemDto['status']) =>
    teardownOrderStatusLabel(this.i18n, s);

  protected statusClass = teardownOrderStatusBadgeClass;

  protected formatDate = (d: string) => formatTeardownDate(this.i18n, d);

  protected bucketHeight(key: AgingBucketKey): string {
    const count = this.agingBuckets()[key];
    const max = this.agingMax();
    return `${Math.max(8, Math.round((count / max) * 100))}%`;
  }

  protected bucketLabel(key: AgingBucketKey): string {
    return this.i18n.translate(`mroDashboard.agingBucket.${key}`);
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    forkJoin({
      confirmed: this.api.listPaged({ pageNumber: 1, pageSize: 50, status: TeardownOrderStatus.Confirmed }),
      partial: this.api.listPaged({ pageNumber: 1, pageSize: 50, status: TeardownOrderStatus.PartiallyReinstalled }),
      closedToday: this.api.listPaged({
        pageNumber: 1,
        pageSize: 50,
        status: TeardownOrderStatus.Closed,
        fromUtc: todayStart.toISOString(),
      }),
      recent: this.api.listPaged({ pageNumber: 1, pageSize: 10, descending: true, sortBy: 'CreatedAt' }),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError((err) => {
          this.error.set(resolveTeardownOrderError(err, this.i18n));
          return of(null);
        }),
      )
      .subscribe(async (data) => {
        if (!data) {
          this.loading.set(false);
          return;
        }

        const openItems = [...(data.confirmed.items ?? []), ...(data.partial.items ?? [])];
        this.openOrdersCount.set((data.confirmed.totalCount ?? 0) + (data.partial.totalCount ?? 0));
        this.closedTodayCount.set(data.closedToday.totalCount ?? 0);
        this.recentRows.set(data.recent.items ?? []);

        const detailIds = openItems.slice(0, 20).map((x) => x.publicId);
        if (detailIds.length === 0) {
          this.avgAgingDays.set(0);
          this.agingBuckets.set({ '0-5': 0, '6-10': 0, '11-20': 0, '21-30': 0, '30+': 0 });
          this.loading.set(false);
          return;
        }

        forkJoin(detailIds.map((id) => this.api.getByPublicId(id)))
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (details) => {
              const lines = flattenPendingTeardownLines(details);
              const days = lines.map((l) => daysSinceTeardown(l.referenceDate));
              this.avgAgingDays.set(
                days.length ? days.reduce((a, b) => a + b, 0) / days.length : 0,
              );
              const buckets: Record<AgingBucketKey, number> = {
                '0-5': 0,
                '6-10': 0,
                '11-20': 0,
                '21-30': 0,
                '30+': 0,
              };
              for (const d of days) {
                buckets[agingBucketForDays(d)]++;
              }
              this.agingBuckets.set(buckets);
              this.loading.set(false);
            },
            error: (err) => {
              this.error.set(resolveTeardownOrderError(err, this.i18n));
              this.loading.set(false);
            },
          });
      });
  }
}
