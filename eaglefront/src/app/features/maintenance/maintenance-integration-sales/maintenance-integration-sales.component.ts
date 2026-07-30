import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { MaintenanceWorkOrderListItemDto } from '../../../core/maintenance/maintenance-work-order.model';
import { authHasMaintenanceWorkOrderViewPermission } from '../../../core/maintenance/maintenance-work-order-permissions';
import { MaintenanceWorkOrdersService } from '../../../core/maintenance/maintenance-work-orders.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  formatWorkOrderDate,
  workOrderStatusBadgeClass,
  workOrderStatusLabel,
} from '../work-orders/work-order.util';
import type { MaintenanceWorkOrderStatusValue } from '../../../core/maintenance/maintenance-work-order.model';

@Component({
  selector: 'app-maintenance-integration-sales',
  imports: [RouterLink, TranslatePipe, DecimalPipe],
  templateUrl: './maintenance-integration-sales.component.html',
  styleUrls: ['./maintenance-integration-sales.component.scss', '../work-orders/_maintenance-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceIntegrationSalesComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(MaintenanceWorkOrdersService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  protected readonly loading = signal(true);
  protected readonly rows = signal<MaintenanceWorkOrderListItemDto[]>([]);

  protected readonly linkedRows = computed(() =>
    this.rows().filter((r) => !!r.linkedSalesInvoicePublicId?.trim()),
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('maintenanceIntegrationSales.noPermission'), 'maintenance-integration-sales-perm-0');
      }
    });

    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.api
      .listPaged({ pageNumber: 1, pageSize: 200 })
      .pipe(
        catchError(() => {
          this.error.set(this.i18n.translate('maintenanceIntegrationSales.loadError'));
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

  protected openWorkOrder(row: MaintenanceWorkOrderListItemDto): void {
    void this.router.navigate(['/app/maintenance/work-orders', row.publicId]);
  }
}
