import { DecimalPipe } from '@angular/common';
import { CurrencyAmountPipe } from '../../../core/currency';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { MaintenanceWorkOrderListItemDto } from '../../../core/maintenance/maintenance-work-order.model';
import { authHasMaintenanceWorkOrderViewPermission } from '../../../core/maintenance/maintenance-work-order-permissions';
import { MaintenanceWorkOrdersService } from '../../../core/maintenance/maintenance-work-orders.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  customerInitials,
  formatWorkOrderDate,
  workOrderStatusBadgeClass,
  workOrderStatusLabel,
} from '../work-orders/work-order.util';
import type { MaintenanceWorkOrderStatusValue } from '../../../core/maintenance/maintenance-work-order.model';

@Component({
  selector: 'app-maintenance-years',
  imports: [TranslatePipe, DecimalPipe,
    CurrencyAmountPipe,
  ],
  templateUrl: './maintenance-years.component.html',
  styleUrls: ['./maintenance-years.component.scss', '../work-orders/_maintenance-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceYearsComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(MaintenanceWorkOrdersService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  protected readonly loading = signal(true);
  protected readonly rows = signal<MaintenanceWorkOrderListItemDto[]>([]);
  protected readonly selectedYear = signal(new Date().getFullYear());

  protected readonly yearOptions = computed(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 6 }, (_, i) => current - i);
  });

  protected readonly yearRows = computed(() =>
    this.rows().filter((r) => new Date(r.createdAt).getFullYear() === this.selectedYear()),
  );

  protected readonly yearCount = computed(() => this.yearRows().length);

  protected readonly yearRevenue = computed(() =>
    this.yearRows().reduce((sum, r) => sum + (r.partsTotal ?? 0), 0),
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('maintenanceYears.noPermission'), 'maintenance-years-perm-0');
      }
    });

    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.api
      .listPaged({ pageNumber: 1, pageSize: 500 })
      .pipe(
        catchError(() => {
          this.error.set(this.i18n.translate('maintenanceYears.loadError'));
          return of({ items: [], totalCount: 0, totalPages: 0 });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        this.rows.set(res.items ?? []);
        this.loading.set(false);
      });
  }

  protected hasViewPermission(): boolean {
    return authHasMaintenanceWorkOrderViewPermission(this.auth);
  }

  protected selectYear(year: number): void {
    this.selectedYear.set(year);
  }

  protected statusLabel(status: MaintenanceWorkOrderStatusValue): string {
    return workOrderStatusLabel(this.i18n, status);
  }

  protected statusClass(status: MaintenanceWorkOrderStatusValue): string {
    return workOrderStatusBadgeClass(status);
  }

  protected formatDate(dateLike: string): string {
    return formatWorkOrderDate(this.i18n, dateLike);
  }

  protected localizedName(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en : ar;
  }

  protected customerAvatar(row: MaintenanceWorkOrderListItemDto): string {
    return customerInitials(row.customerNameAr, row.customerNameEn, this.i18n.lang());
  }

  protected openWorkOrder(row: MaintenanceWorkOrderListItemDto): void {
    void this.router.navigate(['/app/maintenance/work-orders', row.publicId]);
  }
}
