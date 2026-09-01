import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { resolveApiError } from '../../../core/api/resolve-api-error.util';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  InventoryDiscrepancyStatus,
  type DiscrepancyListItemDto,
  type DiscrepancyResolutionTypeValue,
  type InventoryDiscrepancyStatusValue,
} from '../../../core/inventory/inventory-discrepancy.model';
import {
  authHasInventoryDiscrepancyViewPermission,
} from '../../../core/inventory/inventory-discrepancy-permissions';
import { InventoryDiscrepanciesService } from '../../../core/inventory/inventory-discrepancies.service';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-inventory-discrepancy-management',
  imports: [
    FormsModule,
    RouterLink, TranslatePipe,
    AppDateInputComponent,
  ],
  templateUrl: './inventory-discrepancy-management.component.html',
  styleUrl: './inventory-discrepancy-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryDiscrepancyManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  protected readonly DiscrepancyStatus = InventoryDiscrepancyStatus;
  private readonly auth = inject(AuthService);
  private readonly api = inject(InventoryDiscrepanciesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly rows = signal<DiscrepancyListItemDto[]>([]);
  protected readonly draftStatus = signal('');
  protected readonly appliedStatus = signal<InventoryDiscrepancyStatusValue | null>(null);
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly filteredRows = computed(() => this.rows());

  protected readonly summary = computed(() => {
    const all = this.rows();
    return {
      total: all.length,
      open: all.filter((r) => r.status === InventoryDiscrepancyStatus.Open).length,
      investigating: all.filter((r) => r.status === InventoryDiscrepancyStatus.UnderInvestigation).length,
      resolved: all.filter((r) =>
        r.status === InventoryDiscrepancyStatus.Resolved || r.status === InventoryDiscrepancyStatus.Closed,
      ).length,
    };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryDiscrepancyManagement.noPermission'), 'inventory-discrepancy-management-perm-0');
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasInventoryDiscrepancyViewPermission(this.auth);
  }

  protected statusLabel(status: InventoryDiscrepancyStatusValue): string {
    return this.i18n.translate(`inventoryDiscrepancyManagement.status.${status}`);
  }

  protected resolutionLabel(resolution: DiscrepancyResolutionTypeValue | null): string {
    if (!resolution) {
      return '—';
    }
    return this.i18n.translate(`inventoryDiscrepancyManagement.resolution.${resolution}`);
  }

  protected statusClass(status: InventoryDiscrepancyStatusValue): string {
    switch (status) {
      case InventoryDiscrepancyStatus.Open:
        return 'itm-badge--warn';
      case InventoryDiscrepancyStatus.UnderInvestigation:
        return 'itm-badge--info';
      case InventoryDiscrepancyStatus.Resolved:
        return 'itm-badge--success';
      case InventoryDiscrepancyStatus.Closed:
        return 'itm-badge--muted';
      default:
        return '';
    }
  }

  protected formatDate(value: string): string {
    if (!value) {
      return '—';
    }
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toLocaleString(this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-GB');
  }

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
    const raw = this.draftStatus();
    this.appliedStatus.set(raw ? (Number(raw) as InventoryDiscrepancyStatusValue) : null);
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.load();
  }

  protected openDiscrepancy(row: DiscrepancyListItemDto): void {
    void this.router.navigate(['/app/inventory/discrepancies', row.publicId]);
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loading.set(true);
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    this.api
      .list({
        status: this.appliedStatus(),
        fromUtc,
        toUtc,
      })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.rows.set(list),
        error: (err) => {
          this.rows.set([]);
          this.error.set(
            resolveApiError(err, this.i18n, { fallbackKey: 'inventoryDiscrepancyManagement.errorGeneric' }),
          );
        },
      });
  }
}
