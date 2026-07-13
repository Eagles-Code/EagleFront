import { createTransientMessageSignal } from '../../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  StockRequestStatus,
  type StockRequestDetailDto,
  type StockRequestLineDto,
  type StockRequestStatusValue,
} from '../../../../core/inventory/stock-request.model';
import {
  authHasStockRequestEditPermission,
  authHasStockRequestViewPermission,
} from '../../../../core/inventory/stock-request-permissions';
import { StockRequestsService } from '../../../../core/inventory/stock-requests.service';
import { resolveStockRequestError } from '../stock-request-error.util';
import { AppButtonComponent } from '../../../../shared/components';
import { AppDetailsPageComponent } from '../../../../shared/components';
import { AppStatusBadgeComponent } from '../../../../shared/components';

@Component({
  selector: 'app-stock-request-detail',
  imports: [
    RouterLink,
    TranslatePipe,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './stock-request-detail.component.html',
  styleUrl: './stock-request-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockRequestDetailComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly StockRequestStatus = StockRequestStatus;
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(StockRequestsService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly message = createTransientMessageSignal();
  protected readonly row = signal<StockRequestDetailDto | null>(null);

  protected readonly publicId = computed(
    () => this.route.snapshot.paramMap.get('publicId') ?? '',
  );

  protected readonly pageTitle = computed(() => {
    const r = this.row();
    return r
      ? `${this.i18n.translate('stockRequestDetail.pageTitle')} #${r.code}`
      : this.i18n.translate('stockRequestDetail.pageTitle');
  });

  protected readonly pageDescription = computed(() => {
    const r = this.row();
    return r ? this.warehouseName('requesting') : null;
  });

  constructor() {
    this.loadDetail();
  }

  protected hasViewPermission(): boolean {
    return authHasStockRequestViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasStockRequestEditPermission(this.auth);
  }

  protected canSubmit(): boolean {
    const r = this.row();
    return !!r && r.status === StockRequestStatus.Draft && this.hasEditPermission();
  }

  protected warehouseName(kind: 'requesting' | 'supplying'): string {
    const r = this.row();
    if (!r) {
      return '—';
    }
    if (kind === 'requesting') {
      return this.i18n.lang() === 'en' ? r.requestingWarehouseNameEn : r.requestingWarehouseNameAr;
    }
    return this.i18n.lang() === 'en' ? r.supplyingWarehouseNameEn : r.supplyingWarehouseNameAr;
  }

  protected productName(line: StockRequestLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected statusLabel(status: StockRequestStatusValue): string {
    return this.i18n.translate(`stockRequestManagement.status.${status}`);
  }

  protected statusClass(status: StockRequestStatusValue): string {
    switch (status) {
      case StockRequestStatus.Draft:
        return 'srd-badge--draft';
      case StockRequestStatus.Submitted:
      case StockRequestStatus.UnderReview:
        return 'srd-badge--review';
      case StockRequestStatus.Approved:
      case StockRequestStatus.PartiallyApproved:
      case StockRequestStatus.TransferCreated:
      case StockRequestStatus.Completed:
        return 'srd-badge--approved';
      case StockRequestStatus.Rejected:
      case StockRequestStatus.Cancelled:
        return 'srd-badge--rejected';
      default:
        return '';
    }
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('approved') || className.includes('complete')) return 'success';
    if (className.includes('review') || className.includes('draft')) return 'warn';
    if (className.includes('reject') || className.includes('cancel')) return 'danger';
    return 'info';
  }

  protected formatDate(dateLike?: string | null): string {
    if (!dateLike) {
      return '—';
    }
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) {
      return '—';
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  protected submitRequest(): void {
    const pid = this.publicId();
    if (!pid || !this.canSubmit()) {
      return;
    }
    this.submitting.set(true);
    this.message.set(null);
    this.api
      .submit(pid)
      .pipe(finalize(() => this.submitting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('stockRequestDetail.submitSuccess'));
          this.loadDetail();
        },
        error: (err) => this.message.set(this.resolveError(err)),
      });
  }

  private loadDetail(): void {
    const pid = this.publicId();
    if (!pid || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getByPublicId(pid)
      .pipe(
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((d) => this.row.set(d));
  }

  private resolveError(err: unknown): string {
    return resolveStockRequestError(err, this.i18n);
  }
}
