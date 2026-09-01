import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, concatMap, finalize, forkJoin, from, last, map, of } from 'rxjs';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldComponent } from '../../../core/forms/form-field.component';
import type {
  AssetTransferHistoryItemDto,
  FixedAssetDetailDto,
  FixedAssetListItemDto,
} from '../../../core/fixed-assets/fixed-asset.model';
import { FixedAssetStatus } from '../../../core/fixed-assets/fixed-asset.model';
import { authHasFixedAssetsTransferCreatePermission } from '../../../core/fixed-assets/fixed-assets-permissions';
import { FixedAssetsService } from '../../../core/fixed-assets/fixed-assets.service';
import { BranchesService } from '../../../core/branches/branches.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchListItemDto } from '../../../core/models/branch.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import { canTransferFixedAsset, localizedName } from '../fixed-assets.util';
import { DepreciationMethod, type DepreciationMethodValue } from '../../../core/fixed-assets/asset-category.model';

interface TransferDraftState {
  form: {
    toBranchPublicId: string;
    toCostCenterPublicId: string;
    transferDate: string;
    toCustodianEmployeePublicId: string;
  };
  selectedAssetIds: string[];
}

@Component({
  selector: 'app-transfer-asset',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldComponent, RouterLink,
    AppDateInputComponent,
  ],
  templateUrl: './transfer-asset.component.html',
  styleUrl: './transfer-asset.component.scss',
})
export class TransferAssetComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(FixedAssetsService);
  private readonly branchesApi = inject(BranchesService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly detail = signal<FixedAssetDetailDto | null>(null);
  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly transferableAssets = signal<FixedAssetListItemDto[]>([]);
  protected readonly selectedAssetIds = signal<string[]>([]);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly employeeSearch = signal('');
  protected readonly employeePickerOpen = signal(false);
  protected readonly showFullHistory = signal(false);
  protected readonly draftSaved = signal(false);

  private readonly detailsCache = new Map<string, FixedAssetDetailDto>();

  protected readonly filteredEmployees = computed(() => {
    const q = this.employeeSearch().trim().toLowerCase();
    const list = this.employees();
    if (!q) return list;
    return list.filter(
      (e) =>
        e.displayNameAr.toLowerCase().includes(q) ||
        e.displayNameEn.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q),
    );
  });

  protected readonly selectedEmployeeLabel = computed(() => {
    const id = this.form.controls.toCustodianEmployeePublicId.value;
    if (!id) return '';
    const match = this.employees().find((e) => e.publicId === id);
    return match ? this.employeeLabel(match) : '';
  });

  protected readonly visibleTransfers = computed(() => {
    const d = this.detail();
    if (!d?.transfers.length) return [] as AssetTransferHistoryItemDto[];
    const sorted = [...d.transfers].sort((a, b) => b.transferDate.localeCompare(a.transferDate));
    return this.showFullHistory() ? sorted : sorted.slice(0, 5);
  });

  protected readonly hasMoreHistory = computed(() => {
    const d = this.detail();
    return (d?.transfers.length ?? 0) > 5;
  });

  protected readonly form = this.fb.nonNullable.group({
    toBranchPublicId: ['', Validators.required],
    toCostCenterPublicId: ['', Validators.required],
    transferDate: [new Date().toISOString().slice(0, 10), Validators.required],
    toCustodianEmployeePublicId: [''],
  });

  constructor() {
    effect(() => {
      if (!this.hasPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fixedAssets.common.noPermission'), 'transfer-asset-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId') ?? '';

    forkJoin({
      detail: this.api.getByPublicId(pid),
      branches: this.branchesApi.listPaged({ pageNumber: 1, pageSize: 200 }).pipe(catchError(() => of({ items: [] }))),
      costCenters: this.costCentersApi.lookup(false).pipe(catchError(() => of([] as CostCenterLookupDto[]))),
      activeAssets: this.api
        .listPaged({ pageNumber: 1, pageSize: 500, status: FixedAssetStatus.Active })
        .pipe(catchError(() => of({ items: [] as FixedAssetListItemDto[] }))),
      maintenanceAssets: this.api
        .listPaged({ pageNumber: 1, pageSize: 500, status: FixedAssetStatus.UnderMaintenance })
        .pipe(catchError(() => of({ items: [] as FixedAssetListItemDto[] }))),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, branches, costCenters, activeAssets, maintenanceAssets }) => {
          this.detail.set(detail);
          this.detailsCache.set(detail.publicId, detail);
          this.branches.set(branches.items ?? []);
          this.costCenters.set(costCenters);
          const merged = [...(activeAssets.items ?? []), ...(maintenanceAssets.items ?? [])];
          const byId = new Map<string, FixedAssetListItemDto>();
          for (const row of merged) {
            if (canTransferFixedAsset(row.status)) byId.set(row.publicId, row);
          }
          if (!byId.has(detail.publicId)) {
            byId.set(detail.publicId, this.detailToListItem(detail));
          }
          this.transferableAssets.set([...byId.values()].sort((a, b) => a.code.localeCompare(b.code)));
          this.selectedAssetIds.set([detail.publicId]);
          this.restoreDraft(detail.publicId);
          const branchId = this.form.controls.toBranchPublicId.value;
          if (branchId) this.loadEmployees(branchId);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });

    this.form.controls.toBranchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branchId) => this.onBranchChange(branchId));
  }

  protected hasPermission(): boolean {
    return authHasFixedAssetsTransferCreatePermission(this.auth);
  }

  protected canTransfer(): boolean {
    if (!this.hasPermission() || !this.selectedAssetIds().length) return false;
    return this.selectedAssetIds().every((id) => {
      const cached = this.detailsCache.get(id);
      return cached ? canTransferFixedAsset(cached.status) : true;
    });
  }

  protected assetOptionLabel(row: FixedAssetListItemDto): string {
    return `${row.code} | ${localizedName(this.i18n, row.nameAr, row.nameEn)}`;
  }

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected costCenterLabel(c: CostCenterLookupDto): string {
    return this.i18n.lang() === 'en' ? `${c.code} — ${c.nameEn}` : `${c.code} — ${c.nameAr}`;
  }

  protected localizedBranchName(d: FixedAssetDetailDto): string {
    return this.i18n.lang() === 'en' ? d.branchNameEn : d.branchNameAr;
  }

  protected localizedCostCenterName(d: FixedAssetDetailDto): string {
    return this.i18n.lang() === 'en' ? d.costCenterNameEn : d.costCenterNameAr;
  }

  protected custodianName(d: FixedAssetDetailDto): string {
    const name = this.i18n.lang() === 'en' ? d.custodianNameEn : d.custodianNameAr;
    return name?.trim() || this.i18n.translate('fixedAssets.transferAsset.custodianEmpty');
  }

  protected custodianInitials(d: FixedAssetDetailDto): string {
    const raw = this.i18n.lang() === 'en' ? d.custodianNameEn : d.custodianNameAr;
    if (!raw?.trim()) return '—';
    return raw
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }

  protected employeeLabel(e: EmployeeLookupItemDto): string {
    return this.i18n.lang() === 'en' ? e.displayNameEn || e.displayNameAr : e.displayNameAr || e.displayNameEn;
  }

  protected transferBranchLabel(t: AssetTransferHistoryItemDto, which: 'from' | 'to'): string {
    if (which === 'from') {
      return this.i18n.lang() === 'en' ? t.fromBranchNameEn : t.fromBranchNameAr;
    }
    return this.i18n.lang() === 'en' ? t.toBranchNameEn : t.toBranchNameAr;
  }

  protected transferNo(t: AssetTransferHistoryItemDto): string {
    const suffix = t.publicId.replace(/-/g, '').slice(-5).toUpperCase();
    return `#TRF-${suffix}`;
  }

  protected formatDate(value: string): string {
    if (!value) return '—';
    const date = value.slice(0, 10);
    const [y, m, d] = date.split('-');
    if (!y || !m || !d) return date;
    return `${d}-${m}-${y}`;
  }

  protected onAssetSelectionChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const ids = Array.from(select.selectedOptions).map((option) => option.value).filter(Boolean);
    if (!ids.length) return;
    this.selectedAssetIds.set(ids);
    const primaryId = ids[0];
    const current = this.detail();
    if (current?.publicId !== primaryId) {
      this.loadDetail(primaryId);
    }
  }

  protected onEmployeeSearch(value: string): void {
    this.employeeSearch.set(value);
    this.employeePickerOpen.set(!!value.trim() || this.filteredEmployees().length > 0);
    if (!value.trim()) {
      this.form.patchValue({ toCustodianEmployeePublicId: '' });
    }
  }

  protected selectEmployee(employee: EmployeeLookupItemDto): void {
    this.form.patchValue({ toCustodianEmployeePublicId: employee.publicId });
    this.employeeSearch.set(this.employeeLabel(employee));
    this.employeePickerOpen.set(false);
  }

  protected toggleHistory(): void {
    this.showFullHistory.update((open) => !open);
  }

  protected saveDraft(): void {
    const pid = this.route.snapshot.paramMap.get('publicId');
    if (!pid) return;
    const payload: TransferDraftState = {
      form: this.form.getRawValue(),
      selectedAssetIds: this.selectedAssetIds(),
    };
    sessionStorage.setItem(this.draftStorageKey(pid), JSON.stringify(payload));
    this.draftSaved.set(true);
  }

  protected cancel(): void {
    void this.router.navigate(['/app/fixed-assets/register', this.route.snapshot.paramMap.get('publicId')]);
  }

  protected submitForApproval(): void {
    if (!this.canTransfer() || this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }

    const raw = this.form.getRawValue();
    const ids = this.selectedAssetIds();
    this.saving.set(true);
    this.ensureDetails(ids)
      .pipe(
        concatMap(() =>
          from(ids).pipe(
            concatMap((id) => {
              const asset = this.detailsCache.get(id);
              if (!asset) {
                return this.api.getByPublicId(id).pipe(
                  concatMap((fresh) => {
                    this.detailsCache.set(id, fresh);
                    return this.transferOne(fresh, raw);
                  }),
                );
              }
              return this.transferOne(asset, raw);
            }),
          ),
        ),
        last(),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          const primary = ids[0] ?? this.route.snapshot.paramMap.get('publicId');
          sessionStorage.removeItem(this.draftStorageKey(primary ?? ''));
          void this.router.navigate(['/app/fixed-assets/register', primary]);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private transferOne(
    asset: FixedAssetDetailDto,
    raw: ReturnType<typeof this.form.getRawValue>,
  ) {
    return this.api
      .transfer(asset.publicId, {
        toBranchPublicId: raw.toBranchPublicId,
        toCostCenterPublicId: raw.toCostCenterPublicId,
        transferDate: raw.transferDate,
        reason: null,
        notes: null,
        rowVersion: asset.rowVersion,
      })
      .pipe(
        concatMap(() => {
          const custodianId = raw.toCustodianEmployeePublicId?.trim();
          if (!custodianId) return of(undefined);
          return this.api.getByPublicId(asset.publicId).pipe(
            concatMap((fresh) =>
              this.api.update(asset.publicId, {
                nameAr: fresh.nameAr,
                nameEn: fresh.nameEn,
                branchPublicId: fresh.branchPublicId,
                costCenterPublicId: fresh.costCenterPublicId,
                assetCategoryPublicId: fresh.assetCategoryPublicId,
                acquisitionDate: fresh.acquisitionDate,
                acquisitionCost: fresh.acquisitionCost,
                salvageValue: fresh.salvageValue,
                usefulLifeMonths: fresh.usefulLifeMonths,
                depreciationMethod: this.parseDepreciationMethod(fresh.depreciationMethod),
                custodianEmployeePublicId: custodianId,
                rowVersion: fresh.rowVersion,
              }),
            ),
          );
        }),
      );
  }

  private ensureDetails(ids: string[]) {
    const missing = ids.filter((id) => !this.detailsCache.has(id));
    if (!missing.length) return of(undefined);
    return forkJoin(missing.map((id) => this.api.getByPublicId(id))).pipe(
      map((rows) => {
        for (const row of rows) this.detailsCache.set(row.publicId, row);
      }),
    );
  }

  private loadDetail(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.detail.set(detail);
          this.detailsCache.set(detail.publicId, detail);
          this.showFullHistory.set(false);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private onBranchChange(branchId: string): void {
    this.form.patchValue({ toCustodianEmployeePublicId: '' });
    this.employeeSearch.set('');
    this.employeePickerOpen.set(false);
    this.loadEmployees(branchId);
  }

  private loadEmployees(branchId: string): void {
    if (!branchId) {
      this.employees.set([]);
      return;
    }
    this.employeesApi
      .lookup(branchId)
      .pipe(catchError(() => of([] as EmployeeLookupItemDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.employees.set(list));
  }

  private restoreDraft(routePublicId: string): void {
    const raw = sessionStorage.getItem(this.draftStorageKey(routePublicId));
    if (!raw) return;
    try {
      const draft = JSON.parse(raw) as TransferDraftState;
      this.form.patchValue(draft.form);
      if (draft.selectedAssetIds?.length) {
        const valid = draft.selectedAssetIds.filter((id) =>
          this.transferableAssets().some((row) => row.publicId === id),
        );
        if (valid.length) this.selectedAssetIds.set(valid);
      }
      const branchId = draft.form.toBranchPublicId;
      if (branchId) this.loadEmployees(branchId);
      const custodianId = draft.form.toCustodianEmployeePublicId;
      if (custodianId) {
        this.employeesApi
          .lookup(branchId)
          .pipe(catchError(() => of([] as EmployeeLookupItemDto[])), takeUntilDestroyed(this.destroyRef))
          .subscribe((list) => {
            this.employees.set(list);
            const match = list.find((e) => e.publicId === custodianId);
            if (match) this.employeeSearch.set(this.employeeLabel(match));
          });
      }
    } catch {
      sessionStorage.removeItem(this.draftStorageKey(routePublicId));
    }
  }

  private draftStorageKey(publicId: string): string {
    return `fa-transfer-draft-${publicId}`;
  }

  private parseDepreciationMethod(raw: DepreciationMethodValue | string): DepreciationMethodValue {
    const value = String(raw);
    if (value === 'DecliningBalance' || value === '2') {
      return DepreciationMethod.DecliningBalance;
    }
    return DepreciationMethod.StraightLine;
  }

  private detailToListItem(d: FixedAssetDetailDto): FixedAssetListItemDto {
    return {
      publicId: d.publicId,
      code: d.code,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      status: d.status,
      branchPublicId: d.branchPublicId,
      branchNameAr: d.branchNameAr,
      branchNameEn: d.branchNameEn,
      assetCategoryPublicId: d.assetCategoryPublicId,
      categoryNameAr: d.categoryNameAr,
      categoryNameEn: d.categoryNameEn,
      costCenterPublicId: d.costCenterPublicId,
      costCenterNameAr: d.costCenterNameAr,
      costCenterNameEn: d.costCenterNameEn,
      acquisitionDate: d.acquisitionDate,
      acquisitionCost: d.acquisitionCost,
      accumulatedDepreciation: d.accumulatedDepreciation,
      bookValue: d.bookValue,
      custodianNameAr: d.custodianNameAr,
      custodianNameEn: d.custodianNameEn,
    };
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) return err.message;
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('fixedAssets.common.noPermission');
    }
    return this.i18n.translate('fixedAssets.common.actionError');
  }
}
