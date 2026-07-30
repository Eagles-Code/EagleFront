import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, switchMap } from 'rxjs/operators';
import { of } from 'rxjs';
import { resolveApiError } from '../../../core/api/resolve-api-error.util';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  DiscrepancyResolutionType,
  InventoryDiscrepancyStatus,
  type DiscrepancyDetailDto,
  type DiscrepancyLineDto,
  type DiscrepancyResolutionTypeValue,
  type InventoryDiscrepancyStatusValue,
} from '../../../core/inventory/inventory-discrepancy.model';
import { authHasInventoryDiscrepancyEditPermission } from '../../../core/inventory/inventory-discrepancy-permissions';
import { InventoryDiscrepanciesService } from '../../../core/inventory/inventory-discrepancies.service';

@Component({
  selector: 'app-inventory-discrepancy-detail',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './inventory-discrepancy-detail.component.html',
  styleUrl: './inventory-discrepancy-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryDiscrepancyDetailComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  protected readonly ResolutionType = DiscrepancyResolutionType;
  private readonly auth = inject(AuthService);
  private readonly api = inject(InventoryDiscrepanciesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly actionLoading = signal(false);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly detail = signal<DiscrepancyDetailDto | null>(null);
  protected readonly investigateComment = signal('');
  protected readonly resolutionType = signal<DiscrepancyResolutionTypeValue>(
    DiscrepancyResolutionType.AcceptReceivedOnly,
  );

  protected onResolutionTypeChange(raw: string): void {
    const n = Number(raw);
    if (n >= 1 && n <= 6) {
      this.resolutionType.set(n as DiscrepancyResolutionTypeValue);
    }
  }
  protected readonly resolveNotes = signal('');

  constructor() {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const publicId = params.get('publicId')?.trim();
          if (!publicId) {
            this.loading.set(false);
            this.detail.set(null);
            return of(null);
          }
          this.loading.set(true);
          this.successMessage.set(null);
          return this.api.getByPublicId(publicId).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (d) => this.detail.set(d),
        error: (err) => {
          this.detail.set(null);
          this.error.set(
            resolveApiError(err, this.i18n, { fallbackKey: 'inventoryDiscrepancyDetail.errorGeneric' }),
          );
        },
      });
  }

  protected hasEditPermission(): boolean {
    return authHasInventoryDiscrepancyEditPermission(this.auth);
  }

  protected statusLabel(status: InventoryDiscrepancyStatusValue): string {
    return this.i18n.translate(`inventoryDiscrepancyManagement.status.${status}`);
  }

  protected resolutionLabel(resolution: DiscrepancyResolutionTypeValue): string {
    return this.i18n.translate(`inventoryDiscrepancyManagement.resolution.${resolution}`);
  }

  protected statusClass(status: InventoryDiscrepancyStatusValue): string {
    switch (status) {
      case InventoryDiscrepancyStatus.Open:
        return 'idd-badge--warn';
      case InventoryDiscrepancyStatus.UnderInvestigation:
        return 'idd-badge--info';
      case InventoryDiscrepancyStatus.Resolved:
        return 'idd-badge--success';
      case InventoryDiscrepancyStatus.Closed:
        return 'idd-badge--muted';
      default:
        return '';
    }
  }

  protected warehouseName(d: DiscrepancyDetailDto, kind: 'from' | 'to'): string {
    if (kind === 'from') {
      return this.i18n.lang() === 'en' ? d.fromWarehouseNameEn : d.fromWarehouseNameAr;
    }
    return this.i18n.lang() === 'en' ? d.toWarehouseNameEn : d.toWarehouseNameAr;
  }

  protected productName(line: DiscrepancyLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected formatDate(value: string): string {
    if (!value) {
      return '—';
    }
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toLocaleString(this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-GB');
  }

  protected canInvestigate(d: DiscrepancyDetailDto): boolean {
    return this.hasEditPermission() && d.status === InventoryDiscrepancyStatus.Open;
  }

  protected canResolve(d: DiscrepancyDetailDto): boolean {
    return (
      this.hasEditPermission() &&
      (d.status === InventoryDiscrepancyStatus.Open ||
        d.status === InventoryDiscrepancyStatus.UnderInvestigation)
    );
  }

  protected investigate(): void {
    const d = this.detail();
    if (!d) {
      return;
    }
    this.actionLoading.set(true);
    this.api
      .investigate(d.publicId, this.investigateComment().trim() || undefined)
      .pipe(
        switchMap(() => this.api.getByPublicId(d.publicId)),
        finalize(() => this.actionLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (refreshed) => {
          this.detail.set(refreshed);
          this.investigateComment.set('');
          this.successMessage.set(this.i18n.translate('inventoryDiscrepancyDetail.saved'));
        },
        error: (err) =>
          this.error.set(
            resolveApiError(err, this.i18n, { fallbackKey: 'inventoryDiscrepancyDetail.errorGeneric' }),
          ),
      });
  }

  protected resolve(): void {
    const d = this.detail();
    if (!d) {
      return;
    }
    this.actionLoading.set(true);
    this.api
      .resolve(d.publicId, this.resolutionType(), this.resolveNotes().trim() || undefined)
      .pipe(
        switchMap(() => this.api.getByPublicId(d.publicId)),
        finalize(() => this.actionLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (refreshed) => {
          this.detail.set(refreshed);
          this.successMessage.set(this.i18n.translate('inventoryDiscrepancyDetail.saved'));
        },
        error: (err) =>
          this.error.set(
            resolveApiError(err, this.i18n, { fallbackKey: 'inventoryDiscrepancyDetail.errorGeneric' }),
          ),
      });
  }

  protected back(): void {
    void this.router.navigate(['/app/inventory/discrepancies']);
  }
}
