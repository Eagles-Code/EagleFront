import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { NgTemplateOutlet } from '@angular/common';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  CostCenterActivityLineDto,
  CostCenterListItemDto,
  CostCenterLookupDto,
} from '../../../core/models/cost-center.model';
import {
  buildCostCenterTree,
  collectDescendantIds,
  costCenterDisplayName,
  costCenterLookupLabel,
  filterTree,
  type CostCenterTreeNode,
} from '../cost-center-tree.util';

const TREE_PAGE_SIZE = 500;

function currentMonthDateRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const mm = String(m + 1).padStart(2, '0');
  const lastDay = new Date(y, m + 1, 0).getDate();
  return {
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

export interface CostDistributionRow {
  publicId: string;
  label: string;
  amount: number;
  percent: number;
}

@Component({
  selector: 'app-cost-center-management',
  imports: [TranslatePipe, ReactiveFormsModule, NgTemplateOutlet, FormFieldFooterComponent],
  templateUrl: './cost-center-management.component.html',
  styleUrl: './cost-center-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CostCenterManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly costApi = inject(CostCentersService);
  private readonly reportsApi = inject(AccountingReportsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  private readonly loadRequest = new Subject<void>();

  protected readonly shouldShowFieldError = shouldShowFieldError;
  protected readonly lang = this.i18n.lang;

  protected readonly loading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly activityLoading = signal(false);
  protected readonly quickSaving = signal(false);
  protected readonly items = signal<CostCenterListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly parentLookup = signal<CostCenterLookupDto[]>([]);
  protected readonly activityLines = signal<CostCenterActivityLineDto[]>([]);

  protected readonly searchInput = signal('');
  protected readonly expandedIds = signal<Set<string>>(new Set());
  protected readonly selectedPublicId = signal<string | null>(null);
  protected readonly quickIsCreate = signal(true);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  protected readonly quickForm = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    parentCostCenterPublicId: [''],
    annualBudget: [null as number | null, [Validators.min(0)]],
  });

  protected readonly treeRoots = computed(() => buildCostCenterTree(this.items()));

  protected readonly filteredTree = computed(() =>
    filterTree(this.treeRoots(), this.searchInput(), this.lang()),
  );

  protected readonly statTotalDisplay = computed(() => {
    const n = this.totalCount();
    return n > 0 ? String(n) : '—';
  });

  protected readonly statExpensesDisplay = computed(() => {
    if (!this.canLoadActivity()) {
      return null;
    }
    const total = this.activityLines().reduce(
      (sum, line) => sum + Math.abs(line.netDebitMinusCredit),
      0,
    );
    if (this.activityLoading()) {
      return '…';
    }
    if (!this.activityLines().length) {
      return '—';
    }
    return total;
  });

  protected readonly distributionRows = computed((): CostDistributionRow[] => {
    const lines = this.activityLines();
    if (!lines.length) {
      return [];
    }
    const mapped = lines.map((line) => ({
      publicId: line.costCenterPublicId,
      label: `${line.code} — ${costCenterDisplayName(line, this.lang())}`,
      amount: Math.abs(line.netDebitMinusCredit),
    }));
    const total = mapped.reduce((s, r) => s + r.amount, 0);
    if (total <= 0) {
      return mapped.slice(0, 5).map((r) => ({ ...r, percent: 0 }));
    }
    return mapped
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map((r) => ({ ...r, percent: Math.round((r.amount / total) * 100) }));
  });

  protected readonly parentOptions = computed(() => {
    const lang = this.lang();
    const editingId = this.selectedPublicId();
    const blocked = editingId ? collectDescendantIds(editingId, this.items()) : new Set<string>();
    return this.parentLookup()
      .filter((p) => !editingId || !blocked.has(p.publicId))
      .map((p) => ({
        value: p.publicId,
        label: costCenterLookupLabel(p, lang),
      }));
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('costCenterManagement.noPermission'), 'cost-center-management-perm-0');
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
            list: this.costApi.listPaged({
              pageNumber: 1,
              pageSize: TREE_PAGE_SIZE,
              sortBy: 'code',
              descending: false,
              includeInactive: true,
            }),
            lookup: this.costApi.lookup(true).pipe(catchError(() => of([] as CostCenterLookupDto[]))),
          }).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ list, lookup }) => {
          this.items.set(list.items ?? []);
          this.totalCount.set(list.totalCount ?? list.items?.length ?? 0);
          if (lookup) {
            this.parentLookup.set(lookup);
          }
          this.expandAll();
          if (this.canLoadActivity()) {
            this.loadActivity();
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Accounting.CostCenter.View');
  }

  protected hasCreatePermission(): boolean {
    return this.auth.hasPermission('Accounting.CostCenter.Create');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Accounting.CostCenter.Edit');
  }

  protected hasDeletePermission(): boolean {
    return this.auth.hasPermission('Accounting.CostCenter.Delete');
  }

  protected canLoadActivity(): boolean {
    return (
      !!this.tokenStore.getBranchPublicId() && this.auth.hasPermission('Accounting.Journal.View')
    );
  }

  protected displayName(item: CostCenterListItemDto): string {
    return costCenterDisplayName(item, this.lang());
  }

  protected parentLabel(item: CostCenterListItemDto): string | null {
    if (!item.parentCostCenterPublicId) {
      return null;
    }
    const parent = this.items().find((p) => p.publicId === item.parentCostCenterPublicId);
    if (!parent) {
      return null;
    }
    return `${parent.code}`;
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
    const ids = new Set(this.items().map((i) => i.publicId));
    this.expandedIds.set(ids);
  }

  protected collapseAll(): void {
    this.expandedIds.set(new Set());
  }

  protected selectNode(node: CostCenterTreeNode): void {
    if (!this.hasEditPermission()) {
      return;
    }
    this.quickIsCreate.set(false);
    this.selectedPublicId.set(node.item.publicId);
    this.quickForm.patchValue({
      nameAr: node.item.nameAr,
      nameEn: node.item.nameEn,
      parentCostCenterPublicId: node.item.parentCostCenterPublicId ?? '',
      annualBudget: node.item.annualBudget ?? null,
    });
    this.quickForm.controls.code.enable({ emitEvent: false });
    this.quickForm.patchValue({ code: node.item.code });
    this.quickForm.controls.code.disable({ emitEvent: false });
  }

  protected resetQuickForm(): void {
    this.quickIsCreate.set(true);
    this.selectedPublicId.set(null);
    this.quickForm.reset({
      code: '',
      nameAr: '',
      nameEn: '',
      parentCostCenterPublicId: '',
      annualBudget: null,
    });
    this.quickForm.controls.code.disable({ emitEvent: false });
  }

  protected openNewPage(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/cost-centers/new');
  }

  protected openEditPage(publicId: string): void {
    void this.router.navigate(['/app/cost-centers', publicId, 'edit']);
  }

  protected saveQuick(): void {
    if (this.quickIsCreate() ? !this.hasCreatePermission() : !this.hasEditPermission()) {
      return;
    }
    if (this.quickForm.invalid) {
      revealFormValidationErrors(this.quickForm, this.showFieldErrors);
      return;
    }
    const raw = this.quickForm.getRawValue();
    const parent = raw.parentCostCenterPublicId?.trim() || null;
    const payload = {
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      parentCostCenterPublicId: parent,
      annualBudget: raw.annualBudget ?? null,
    };
    this.quickSaving.set(true);
    const onDone = {
      next: () => {
        this.resetQuickForm();
        this.refresh();
      },
      error: (err: unknown) => this.error.set(this.resolveError(err)),
    };
    const donePipe = finalize(() => this.quickSaving.set(false));
    if (this.quickIsCreate()) {
      this.costApi
        .create(payload)
        .pipe(donePipe, takeUntilDestroyed(this.destroyRef))
        .subscribe(onDone);
    } else {
      this.costApi
        .update(this.selectedPublicId()!, payload)
        .pipe(donePipe, takeUntilDestroyed(this.destroyRef))
        .subscribe(onDone);
    }
  }

  protected confirmDeleteNode(node: CostCenterTreeNode, event: Event): void {
    event.stopPropagation();
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('costCenterManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(node.item.publicId);
    this.costApi
      .delete(node.item.publicId)
      .pipe(
        finalize(() => this.rowBusyPublicId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          if (this.selectedPublicId() === node.item.publicId) {
            this.resetQuickForm();
          }
          this.refresh();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected rowBusy(publicId: string): boolean {
    return this.rowBusyPublicId() === publicId;
  }

  protected formatCurrency(value: number | string | null): string {
    if (value === null || value === '…') {
      return '—';
    }
    if (typeof value === 'string') {
      return value;
    }
    return this.currencyFormat.format(value, null, 0);
  }

  private ensureUserThenLoad(): void {
    if (this.auth.user()) {
      this.refresh();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.refresh(),
      error: () => this.refresh(),
    });
  }

  private refresh(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loadRequest.next();
    this.costApi
      .lookup(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.parentLookup.set(list),
        error: () => undefined,
      });
  }

  private loadActivity(): void {
    const branchId = this.tokenStore.getBranchPublicId();
    if (!branchId || !this.canLoadActivity()) {
      return;
    }
    const { from, to } = currentMonthDateRange();
    this.activityLoading.set(true);
    this.reportsApi
      .getCostCenterActivity(branchId, from, to)
      .pipe(
        finalize(() => this.activityLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (report) => this.activityLines.set(report.lines ?? []),
        error: () => this.activityLines.set([]),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('costCenterManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
