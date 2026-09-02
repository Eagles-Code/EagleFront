import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  catchError,
  concatMap,
  finalize,
  forkJoin,
  from,
  map,
  of,
  switchMap,
  toArray,
} from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { InventorySerialsService } from '../../../core/inventory/inventory-serials.service';
import type { InventorySerialListItemDto } from '../../../core/inventory/inventory-serial.model';
import { BomsService } from '../../../core/manufacturing/boms.service';
import type { BomListItemDto } from '../../../core/manufacturing/bom.model';
import {
  TeardownOrderReason,
  TeardownOrderStatus,
  type TeardownOrderReasonValue,
} from '../../../core/mro/teardown-order.model';
import {
  authHasTeardownOrderCreatePermission,
  authHasTeardownOrderEditPermission,
} from '../../../core/mro/teardown-order-permissions';
import { resolveTeardownOrderError } from '../../../core/mro/teardown-order-error.util';
import { TeardownOrdersService } from '../../../core/mro/teardown-orders.service';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import {
  filterOpeningBalanceProducts,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import {
  TEARDOWN_ORDER_REASON_OPTIONS,
  formatTeardownDate,
  teardownOrderReasonLabel,
  userInitials,
} from '../teardown-order.util';

const PRODUCT_CATALOG_MAX = 20;
let draftLineSeq = 0;

interface DraftPartLine {
  id: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  variantPublicId: string | null;
  qty: number;
  removedSerialNumber: string;
  requiresSerial: boolean;
  persisted: boolean;
  linePublicId?: string;
}

@Component({
  selector: 'app-teardown-order-form',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, FormFieldFooterComponent,
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './teardown-order-form.component.html',
  styleUrls: ['./teardown-order-form.component.scss', '../_mro-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeardownOrderFormComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly api = inject(TeardownOrdersService);
  private readonly serialsApi = inject(InventorySerialsService);
  private readonly bomsApi = inject(BomsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly reasonOptions = TEARDOWN_ORDER_REASON_OPTIONS;
  protected readonly TeardownOrderStatus = TeardownOrderStatus;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly info = signal<string | null>(null);
  protected readonly showFieldErrors = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly parentSerials = signal<InventorySerialListItemDto[]>([]);
  protected readonly bomOptions = signal<BomListItemDto[]>([]);
  protected readonly draftLines = signal<DraftPartLine[]>([]);
  protected readonly productCatalog = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productSearch = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly bomLoading = signal(false);
  protected readonly editPublicId = signal<string | null>(null);
  protected readonly orderDocumentNo = signal('');
  protected readonly orderCreatedAt = signal<string | null>(null);
  protected readonly readOnly = signal(false);

  protected readonly isEdit = computed(() => !!this.editPublicId());
  protected readonly pageTitleKey = computed(() =>
    this.isEdit() ? 'teardownOrderForm.pageTitleEdit' : 'teardownOrderForm.pageTitle',
  );
  protected readonly currentUser = computed(() => this.auth.user());
  protected readonly technicianInitials = computed(() => {
    const u = this.currentUser();
    if (!u) return '?';
    return userInitials(u.fullNameAr, u.fullNameEn, this.i18n.lang());
  });
  protected readonly technicianName = computed(() => {
    const u = this.currentUser();
    if (!u) return '—';
    return this.i18n.lang() === 'en' ? u.fullNameEn || u.fullNameAr : u.fullNameAr || u.fullNameEn;
  });
  protected readonly selectedParentSerial = computed(() => {
    const id = this.form.controls.parentAssetSerialPublicId.value;
    return this.parentSerials().find((s) => s.publicId === id) ?? null;
  });

  protected readonly filteredProductSuggestions = computed(() => {
    const q = this.productSearch().trim();
    if (!q) return [];
    return filterOpeningBalanceProducts(this.productCatalog(), q, PRODUCT_CATALOG_MAX);
  });

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    warehousePublicId: ['', Validators.required],
    parentAssetSerialPublicId: ['', Validators.required],
    reason: [TeardownOrderReason.MaintenanceRepair as TeardownOrderReasonValue, Validators.required],
    sourceBomPublicId: [''],
    notesAr: [''],
  });

  constructor() {
    this.form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branchId) => {
        this.form.controls.warehousePublicId.setValue('');
        this.form.controls.parentAssetSerialPublicId.setValue('');
        this.parentSerials.set([]);
        this.loadWarehouses(branchId);
      });

    this.form.controls.warehousePublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((warehouseId) => {
        this.form.controls.parentAssetSerialPublicId.setValue('');
        this.loadParentSerials(warehouseId);
      });

    this.form.controls.parentAssetSerialPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((serialId) => {
        const serial = this.parentSerials().find((s) => s.publicId === serialId);
        if (serial?.productPublicId) {
          this.loadBomsForProduct(serial.productPublicId, serial.productVariantPublicId);
        } else {
          this.bomOptions.set([]);
          this.form.controls.sourceBomPublicId.setValue('');
        }
      });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const publicId = params.get('publicId');
      this.editPublicId.set(publicId);
      this.bootstrap(publicId);
    });
  }

  protected canCreate(): boolean {
    return authHasTeardownOrderCreatePermission(this.auth);
  }

  protected canEdit(): boolean {
    return authHasTeardownOrderEditPermission(this.auth);
  }

  protected reasonLabel(reason: TeardownOrderReasonValue): string {
    return teardownOrderReasonLabel(this.i18n, reason);
  }

  protected formatDate(dateLike?: string | null): string {
    return formatTeardownDate(this.i18n, dateLike);
  }

  protected localizedName(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en || ar : ar || en;
  }

  protected productLabel(p: OpeningBalanceProductOption): string {
    return `${p.code} — ${this.localizedName(p.nameAr, p.nameEn)}`;
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productPickerOpen.set(true);
  }

  protected onProductSearchBlur(): void {
    setTimeout(() => this.productPickerOpen.set(false), 150);
  }

  protected addProductLine(option: OpeningBalanceProductOption): void {
    this.productsApi
      .getByPublicId(option.publicId)
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((product) => {
        this.draftLines.update((lines) => [
          ...lines,
          {
            id: `draft-${++draftLineSeq}`,
            productPublicId: option.publicId,
            productCode: option.code,
            productNameAr: option.nameAr,
            productNameEn: option.nameEn,
            variantPublicId: null,
            qty: 1,
            removedSerialNumber: '',
            requiresSerial: product?.hasSerial ?? false,
            persisted: false,
          },
        ]);
        this.productSearch.set('');
        this.productPickerOpen.set(false);
      });
  }

  protected addEmptyLine(): void {
    this.productPickerOpen.set(true);
    this.onProductSearchInput('');
  }

  protected removeLine(lineId: string): void {
    this.draftLines.update((lines) => lines.filter((l) => !(!l.persisted && l.id === lineId)));
  }

  protected updateLineQty(lineId: string, qty: number): void {
    const safeQty = Math.max(1, Math.floor(qty || 1));
    this.draftLines.update((lines) =>
      lines.map((l) => (l.id === lineId && !l.persisted ? { ...l, qty: safeQty } : l)),
    );
  }

  protected updateLineSerial(lineId: string, serial: string): void {
    this.draftLines.update((lines) =>
      lines.map((l) => (l.id === lineId && !l.persisted ? { ...l, removedSerialNumber: serial } : l)),
    );
  }

  protected onBomChange(bomPublicId: string): void {
    this.form.controls.sourceBomPublicId.setValue(bomPublicId);
    if (!bomPublicId) return;
    this.bomLoading.set(true);
    this.bomsApi
      .explodePreview(bomPublicId, 1)
      .pipe(finalize(() => this.bomLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (exploded) => {
          const newLines: DraftPartLine[] = exploded
            .filter((x) => !x.isByProduct)
            .map((x) => ({
              id: `draft-${++draftLineSeq}`,
              productPublicId: x.componentProductPublicId,
              productCode: x.componentProductCode,
              productNameAr: x.componentProductNameAr,
              productNameEn: x.componentProductNameEn,
              variantPublicId: x.componentVariantPublicId,
              qty: Math.max(1, Math.round(x.qty)),
              removedSerialNumber: '',
              requiresSerial: false,
              persisted: false,
            }));
          this.draftLines.update((lines) => [...lines.filter((l) => l.persisted), ...newLines]);
          this.markSerialRequirements(newLines.map((l) => l.productPublicId));
          this.info.set(this.i18n.translate('teardownOrderForm.bomLoaded'));
        },
        error: (err) => this.error.set(resolveTeardownOrderError(err, this.i18n)),
      });
  }

  protected cancel(): void {
    const id = this.editPublicId();
    if (id) {
      void this.router.navigate(['/app/mro/teardown-orders', id]);
      return;
    }
    void this.router.navigate(['/app/mro/teardown-orders']);
  }

  protected save(): void {
    if (this.readOnly()) return;
    if (!this.canCreate() && !this.canEdit()) return;
    this.showFieldErrors.set(true);
    if (this.form.invalid) return;
    const pendingLines = this.draftLines().filter((l) => !l.persisted);
    if (!this.isEdit() && pendingLines.length === 0) {
      this.error.set(this.i18n.translate('teardownOrderForm.validationLinesRequired'));
      return;
    }

    this.saving.set(true);
    const v = this.form.getRawValue();
    const existingId = this.editPublicId();

    this.validatePendingLineSerials(pendingLines)
      .pipe(
        switchMap((validationError) => {
          if (validationError) {
            this.error.set(validationError);
            return EMPTY;
          }

          const createOrUse$ = existingId
            ? of(existingId)
            : this.api.createDraft({
                branchPublicId: v.branchPublicId,
                warehousePublicId: v.warehousePublicId,
                parentAssetSerialPublicId: v.parentAssetSerialPublicId,
                reason: Number(v.reason) as TeardownOrderReasonValue,
                sourceBomPublicId: v.sourceBomPublicId || null,
              });

          return createOrUse$.pipe(
            switchMap((orderId) => {
              if (pendingLines.length === 0) return of(orderId);
              const payloads = pendingLines.flatMap((line) =>
                Array.from({ length: line.qty }, () => ({
                  componentProductPublicId: line.productPublicId,
                  componentVariantPublicId: line.variantPublicId,
                  removedSerialNumber: line.removedSerialNumber.trim() || null,
                })),
              );
              return from(payloads).pipe(
                concatMap((payload) => this.api.addLine(orderId, payload)),
                toArray(),
                map(() => orderId),
              );
            }),
          );
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (orderId) => {
          if (!orderId) return;
          void this.router.navigate(['/app/mro/teardown-orders', orderId]);
        },
        error: (err) => this.error.set(resolveTeardownOrderError(err, this.i18n)),
      });
  }

  private validatePendingLineSerials(lines: DraftPartLine[]) {
    if (lines.length === 0) {
      return of(null as string | null);
    }
    const missingTracked = lines.some((l) => l.requiresSerial && !l.removedSerialNumber.trim());
    if (missingTracked) {
      return of(this.i18n.translate('teardownOrderForm.validationPartSerialRequired'));
    }

    const unchecked = lines.filter((l) => !l.requiresSerial);
    if (unchecked.length === 0) {
      return of(null as string | null);
    }

    const unique = [...new Set(unchecked.map((l) => l.productPublicId))];
    return forkJoin(
      unique.map((id) =>
        this.productsApi.getByPublicId(id).pipe(catchError(() => of(null))),
      ),
    ).pipe(
      map((products) => {
        const byId = new Map(products.filter(Boolean).map((p) => [p!.publicId, p!]));
        const needsSerial = unchecked.some((line) => {
          const product = byId.get(line.productPublicId);
          return product?.hasSerial && !line.removedSerialNumber.trim();
        });
        return needsSerial
          ? this.i18n.translate('teardownOrderForm.validationPartSerialRequired')
          : null;
      }),
    );
  }

  private markSerialRequirements(productPublicIds: string[]): void {
    const unique = [...new Set(productPublicIds.filter(Boolean))];
    if (unique.length === 0) return;
    forkJoin(unique.map((id) => this.productsApi.getByPublicId(id).pipe(catchError(() => of(null)))))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((products) => {
        const serialById = new Map(
          products.filter(Boolean).map((p) => [p!.publicId, p!.hasSerial] as const),
        );
        this.draftLines.update((lines) =>
          lines.map((line) => {
            const requiresSerial = serialById.get(line.productPublicId);
            if (requiresSerial === undefined) return line;
            return { ...line, requiresSerial };
          }),
        );
      });
  }

  private bootstrap(publicId: string | null): void {
    this.loading.set(true);
    forkJoin({
      branches: this.branchLookup.getLookup().pipe(catchError(() => of([] as BranchLookupItem[]))),
      products: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      user: this.auth.user() ? of(null) : this.auth.loadCurrentUser().pipe(catchError(() => of(null))),
    })
      .pipe(
        switchMap(({ branches, products }) => {
          this.branches.set(branches ?? []);
          this.productCatalog.set(products.map((p) => toOpeningBalanceProductOption(p)));
          if (!publicId) {
            this.loading.set(false);
            return EMPTY;
          }
          return this.api.getByPublicId(publicId);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (detail) => {
          if (!detail) return;
          this.orderDocumentNo.set(detail.documentNo);
          this.orderCreatedAt.set(detail.createdAt ?? null);
          const editable = detail.status === TeardownOrderStatus.Draft;
          this.readOnly.set(!editable);
          if (!editable) {
            this.error.set(this.i18n.translate('teardownOrderForm.notEditable'));
          }
          this.form.patchValue(
            {
              branchPublicId: detail.branchPublicId,
              warehousePublicId: detail.warehousePublicId,
              parentAssetSerialPublicId: detail.parentAssetSerialPublicId,
              reason: detail.reason,
              sourceBomPublicId: detail.sourceBomPublicId ?? '',
            },
            { emitEvent: false },
          );
          if (!editable) this.form.disable();
          this.loadWarehouses(detail.branchPublicId);
          this.loadParentSerials(detail.warehousePublicId);
          this.draftLines.set(
            detail.lines.map((line) => ({
              id: line.publicId,
              linePublicId: line.publicId,
              productPublicId: line.componentProductPublicId,
              productCode: line.componentProductPublicId.slice(0, 8),
              productNameAr: line.componentProductPublicId,
              productNameEn: line.componentProductPublicId,
              variantPublicId: line.componentVariantPublicId ?? null,
              qty: 1,
              removedSerialNumber: line.removedSerialNumber ?? '',
              requiresSerial: false,
              persisted: true,
            })),
          );
          this.enrichPersistedLines(detail.lines.map((l) => l.componentProductPublicId));
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.error.set(resolveTeardownOrderError(err, this.i18n));
        },
        complete: () => this.loading.set(false),
      });
  }

  private enrichPersistedLines(productIds: string[]): void {
    const unique = [...new Set(productIds.filter(Boolean))];
    if (unique.length === 0) return;
    from(unique)
      .pipe(
        concatMap((id) =>
          this.productsApi.getByPublicId(id).pipe(
            map((p) => ({ id, p })),
            catchError(() => of(null)),
          ),
        ),
        toArray(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((results) => {
        const mapById = new Map(
          results.filter(Boolean).map((r) => [r!.id, r!.p]),
        );
        this.draftLines.update((lines) =>
          lines.map((line) => {
            const p = mapById.get(line.productPublicId);
            if (!p) return line;
            return {
              ...line,
              productCode: p.code,
              productNameAr: p.nameAr,
              productNameEn: p.nameEn,
              requiresSerial: p.hasSerial,
            };
          }),
        );
      });
  }

  private loadWarehouses(branchPublicId: string): void {
    if (!branchPublicId) {
      this.warehouses.set([]);
      return;
    }
    this.warehousesApi
      .lookup({ branchPublicId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.warehouses.set(items ?? []),
        error: () => this.warehouses.set([]),
      });
  }

  private loadParentSerials(warehousePublicId: string): void {
    if (!warehousePublicId) {
      this.parentSerials.set([]);
      return;
    }
    this.serialsApi
      .listPaged({ pageNumber: 1, pageSize: 200, warehousePublicId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.parentSerials.set(page.items ?? []),
        error: () => this.parentSerials.set([]),
      });
  }

  private loadBomsForProduct(productPublicId: string, _variantPublicId: string | null): void {
    this.bomsApi
      .listPaged({ pageNumber: 1, pageSize: 50, productPublicId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.bomOptions.set(page.items ?? []),
        error: () => this.bomOptions.set([]),
      });
  }
}
