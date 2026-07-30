import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, catchError, finalize, forkJoin, of, switchMap } from 'rxjs';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { AccountChartRowDto, FixedAssetAccountNetBalanceDto, NextAccountCodeDto } from '../../../core/models/account.model';
import { accountCurrencyCode, buildCurrencyLookupMap } from '../account-currency.util';
import {
  accountDisplayName,
  buildAccountTree,
  filterAccountTree,
  type AccountTreeNode,
} from '../account-tree.util';
import { accountsAppPath } from '../accounts.routes';

function todayDateOnly(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

@Component({
  selector: 'app-account-management',
  imports: [TranslatePipe, NgTemplateOutlet],
  templateUrl: './account-management.component.html',
  styleUrl: './account-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly accountsApi = inject(AccountsService);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly loadRequest = new Subject<void>();

  protected readonly lang = this.i18n.lang;
  protected readonly loading = signal(false);
  protected readonly balancesLoading = signal(false);
  protected readonly nextCodeLoading = signal(false);
  protected readonly items = signal<AccountChartRowDto[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly currencyLookupMap = computed(() => buildCurrencyLookupMap(this.currencies()));
  protected readonly balanceByAccountId = signal<Map<string, number>>(new Map());
  protected readonly netBookByAssetAccountId = signal<Map<string, FixedAssetAccountNetBalanceDto>>(new Map());
  protected readonly nextCode = signal<NextAccountCodeDto | null>(null);

  protected readonly searchInput = signal('');
  protected readonly expandedIds = signal<Set<string>>(new Set());
  protected readonly selectedPublicId = signal<string | null>(null);
  protected readonly assistantIsLeaf = signal(true);

  protected readonly treeRoots = computed(() => buildAccountTree(this.items()));

  protected readonly filteredTree = computed(() =>
    filterAccountTree(this.treeRoots(), this.searchInput(), this.lang()),
  );

  protected readonly statTotal = computed(() => this.items().length);
  protected readonly statSubAccounts = computed(() => this.items().filter((i) => i.isLeaf).length);
  protected readonly statInactive = computed(() => this.items().filter((i) => !i.isActive).length);

  protected readonly selectedItem = computed(() => {
    const id = this.selectedPublicId();
    if (!id) {
      return null;
    }
    return this.items().find((i) => i.publicId === id) ?? null;
  });

  protected readonly assistantFormatDescription = computed(() => {
    const nc = this.nextCode();
    if (!nc) {
      return '';
    }
    return this.lang() === 'ar' ? nc.formatDescriptionAr : nc.formatDescriptionEn;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('accountTree.noPermission'), 'account-management-perm-0');
      }
    });

    this.loadRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          return forkJoin({
            chart: this.accountsApi.getChart(true),
            currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
          }).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ chart, currencies }) => {
          this.items.set(chart);
          this.currencies.set(currencies);
          this.expandAll();
          if (this.canLoadBalances()) {
            this.loadBalances();
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Accounting.Account.View');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Accounting.Account.Create');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Accounting.Account.Edit');
  }

  protected canLoadBalances(): boolean {
    return !!this.tokenStore.getBranchPublicId() && this.auth.hasPermission('Accounting.Journal.View');
  }

  protected hasBranch(): boolean {
    return !!this.tokenStore.getBranchPublicId();
  }

  protected displayName(item: AccountChartRowDto): string {
    return accountDisplayName(item, this.lang());
  }

  protected balanceFor(publicId: string): number | null {
    if (!this.canLoadBalances()) {
      return null;
    }
    const map = this.balanceByAccountId();
    if (!map.has(publicId)) {
      return null;
    }
    return map.get(publicId) ?? 0;
  }

  protected hasNetBookValue(publicId: string): boolean {
    return this.netBookByAssetAccountId().has(publicId);
  }

  protected netBookValueFor(publicId: string): number | null {
    const row = this.netBookByAssetAccountId().get(publicId);
    return row ? row.netBookValue : null;
  }

  protected grossCostFor(publicId: string): number | null {
    const row = this.netBookByAssetAccountId().get(publicId);
    if (row) {
      return row.costBalance;
    }
    return this.balanceFor(publicId);
  }

  protected formatBalance(amount: number | null): string {
    if (amount === null) {
      return '—';
    }
    return amount.toLocaleString(this.lang() === 'ar' ? 'ar-EG' : 'en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  protected linkedCurrencyCode(item: AccountChartRowDto): string | null {
    return accountCurrencyCode(item, this.currencyLookupMap());
  }

  protected isExpanded(publicId: string): boolean {
    return this.expandedIds().has(publicId);
  }

  protected toggleExpand(publicId: string, event: Event): void {
    event.stopPropagation();
    const next = new Set(this.expandedIds());
    if (next.has(publicId)) {
      next.delete(publicId);
    } else {
      next.add(publicId);
    }
    this.expandedIds.set(next);
  }

  protected expandAll(): void {
    this.expandedIds.set(new Set(this.items().map((i) => i.publicId)));
  }

  protected collapseAll(): void {
    this.expandedIds.set(new Set());
  }

  protected selectNode(node: AccountTreeNode): void {
    this.selectedPublicId.set(node.item.publicId);
    const isGroup = node.children.length > 0 || !node.item.isLeaf;
    if (isGroup) {
      this.assistantIsLeaf.set(true);
      this.refreshNextCode(node.item.publicId, true);
    } else {
      this.assistantIsLeaf.set(true);
      this.refreshNextCode(node.item.parentAccountPublicId, true);
    }
  }

  protected openNewPage(): void {
    void this.router.navigateByUrl(accountsAppPath('new'));
  }

  protected openNewWithAssistant(): void {
    const selected = this.selectedItem();
    const parentId = selected?.publicId ?? null;
    const isLeaf = this.assistantIsLeaf();
    void this.router.navigate([accountsAppPath('new')], {
      queryParams: {
        parent: parentId ?? undefined,
        isLeaf: isLeaf ? '1' : '0',
      },
    });
  }

  protected openDetails(publicId: string, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigateByUrl(accountsAppPath(publicId));
  }

  protected openEdit(publicId: string, event: Event): void {
    event.stopPropagation();
    void this.router.navigateByUrl(accountsAppPath(`${publicId}/edit`));
  }

  protected levelClass(levelNo: number): string {
    if (levelNo <= 1) {
      return 'coa-tree-node__code--l1';
    }
    if (levelNo === 2) {
      return 'coa-tree-node__code--l2';
    }
    return 'coa-tree-node__code--l3';
  }

  private ensureUserThenLoad(): void {
    this.auth
      .loadCurrentUser()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadRequest.next(),
        error: () => this.loadRequest.next(),
      });
  }

  private loadBalances(): void {
    const branchId = this.tokenStore.getBranchPublicId();
    if (!branchId) {
      return;
    }
    this.balancesLoading.set(true);
    this.reportsApi
      .getTrialBalance(branchId, todayDateOnly())
      .pipe(
        finalize(() => this.balancesLoading.set(false)),
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (rows) => {
          const map = new Map<string, number>();
          for (const row of rows) {
            map.set(row.accountPublicId, row.netBalance);
          }
          this.balanceByAccountId.set(map);
          this.loadNetBookBalances();
        },
      });
  }

  private loadNetBookBalances(): void {
    const branchId = this.tokenStore.getBranchPublicId();
    if (!branchId) {
      return;
    }
    this.accountsApi
      .getFixedAssetNetBalances(branchId, todayDateOnly())
      .pipe(catchError(() => of([] as FixedAssetAccountNetBalanceDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          const map = new Map<string, FixedAssetAccountNetBalanceDto>();
          for (const row of rows) {
            map.set(row.assetAccountPublicId, row);
          }
          this.netBookByAssetAccountId.set(map);
        },
      });
  }

  private refreshNextCode(parentAccountPublicId: string | null, isLeaf: boolean): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.nextCodeLoading.set(true);
    this.accountsApi
      .getNextCode(isLeaf, parentAccountPublicId)
      .pipe(
        finalize(() => this.nextCodeLoading.set(false)),
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (dto) => this.nextCode.set(dto),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('accountTree.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
