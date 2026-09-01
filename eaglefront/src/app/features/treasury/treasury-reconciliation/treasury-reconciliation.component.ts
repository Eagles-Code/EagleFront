import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe, DatePipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  FinancialCashInstrumentKind,
  type CashInstrumentTypeFilter,
  type TreasuryCashInstrumentMovementItemDto,
  type TreasuryCashReconciliationItemDto,
} from '../../../core/models/transaction.model';
import {
  TRANSACTION_PERMISSIONS,
  authHasTransactionPermission,
} from '../../../core/treasury/transactions-permissions';
import { TransactionsService } from '../../../core/treasury/transactions.service';
import { currentYearDateRange } from '../../accounting-reports/report-date.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { resolveApiError } from '../../../core/api/resolve-api-error.util';

function instrumentTypeFilter(item: TreasuryCashReconciliationItemDto): CashInstrumentTypeFilter {
  switch (item.instrument) {
    case FinancialCashInstrumentKind.Bank:
      return 'bank';
    case FinancialCashInstrumentKind.Wallet:
      return 'wallet';
    default:
      return 'safe';
  }
}

@Component({
  selector: 'app-treasury-reconciliation',
  imports: [DecimalPipe, DatePipe, FormsModule, TranslatePipe, AppDateInputComponent],
  templateUrl: './treasury-reconciliation.component.html',
  styleUrl: './treasury-reconciliation.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TreasuryReconciliationComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(TransactionsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly movementsLoading = signal(false);
  protected readonly instruments = signal<TreasuryCashReconciliationItemDto[]>([]);
  protected readonly movements = signal<TreasuryCashInstrumentMovementItemDto[]>([]);
  protected readonly selectedInstrument = signal<TreasuryCashReconciliationItemDto | null>(null);
  protected readonly filterAsOf = signal(new Date().toISOString().slice(0, 10));
  protected readonly filterFrom = signal(currentYearDateRange().from);
  protected readonly filterTo = signal(currentYearDateRange().to);

  protected readonly discrepancyCount = computed(
    () => this.instruments().filter((i) => Math.abs(i.discrepancy) >= 0.01).length,
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('treasuryReconciliation.noPermission'), 'treasury-reconciliation-perm-0');
      }
    });

    afterNextRender(() => {
      const load = () => {
        if (this.hasViewPermission()) {
          this.loadInstruments();
        }
      };
      const u = this.auth.user();
      if (u?.permissions?.length) {
        load();
        return;
      }
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: load,
        error: load,
      });
    });
  }

  protected hasViewPermission(): boolean {
    return authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.view);
  }

  protected effectiveBranchId(): string {
    return this.tokenStore.getBranchPublicId() ?? '';
  }

  protected instrumentKindLabel(item: TreasuryCashReconciliationItemDto): string {
    switch (item.instrument) {
      case FinancialCashInstrumentKind.Bank:
        return this.i18n.translate('treasuryReconciliation.kindBank');
      case FinancialCashInstrumentKind.Wallet:
        return this.i18n.translate('treasuryReconciliation.kindWallet');
      default:
        return this.i18n.translate('treasuryReconciliation.kindSafe');
    }
  }

  protected loadInstruments(): void {
    const branchId = this.effectiveBranchId();
    if (!branchId || !this.hasViewPermission()) {
      return;
    }
    this.loading.set(true);
    this.selectedInstrument.set(null);
    this.movements.set([]);
    this.api
      .getCashInstruments(branchId, this.filterAsOf(), false)
      .pipe(
        catchError((err) => {
          this.error.set(resolveApiError(err, this.i18n, { fallbackKey: 'treasuryReconciliation.noPermission' }));
          return of([] as TreasuryCashReconciliationItemDto[]);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.instruments.set(items));
  }

  protected selectInstrument(item: TreasuryCashReconciliationItemDto): void {
    this.selectedInstrument.set(item);
    this.loadMovements(item);
  }

  protected loadMovements(item: TreasuryCashReconciliationItemDto): void {
    this.movementsLoading.set(true);
    this.api
      .getCashInstrumentMovements(
        item.publicId,
        instrumentTypeFilter(item),
        `${this.filterFrom()}T00:00:00Z`,
        `${this.filterTo()}T23:59:59Z`,
      )
      .pipe(
        catchError(() => of([] as TreasuryCashInstrumentMovementItemDto[])),
        finalize(() => this.movementsLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((rows) => this.movements.set(rows));
  }

  protected formatAmount(n: number): string {
    return n.toLocaleString(this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  protected hasDiscrepancy(item: TreasuryCashReconciliationItemDto): boolean {
    return Math.abs(item.discrepancy) >= 0.01;
  }
}
