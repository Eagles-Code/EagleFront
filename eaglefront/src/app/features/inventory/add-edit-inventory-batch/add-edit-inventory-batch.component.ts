import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import {catchError, finalize, startWith } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  authHasInventoryBatchCreatePermission,
  authHasInventoryBatchEditPermission,
  authHasInventoryBatchViewPermission,
} from '../../../core/inventory/inventory-batch-permissions';
import { InventoryBatchesService } from '../../../core/inventory/inventory-batches.service';
import type { ProductLookupItem } from '../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';

@Component({
  selector: 'app-add-edit-inventory-batch',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent,
    AppDateInputComponent,
  ],
  templateUrl: './add-edit-inventory-batch.component.html',
  styleUrl: './add-edit-inventory-batch.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditInventoryBatchComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly batchesApi = inject(InventoryBatchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);

  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);
  protected readonly variantCode = signal<string | null>(null);
  protected readonly selectedAttachmentNames = signal<string[]>([]);
  protected readonly showFieldErrors = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    warehousePublicId: ['', [Validators.required]],
    productPublicId: ['', [Validators.required]],
    batchNo: ['', [Validators.required, Validators.maxLength(200)]],
    productionDate: [''],
    expiryDate: [''],
    initialQuantity: [1500, [Validators.min(0)]],
    notes: [''],
    unitCost: [0, [Validators.required, Validators.min(0)]],
    isActive: [true],
  });

  protected readonly productionDateValue = toSignal(
    this.form.controls.productionDate.valueChanges.pipe(startWith(this.form.controls.productionDate.value)),
    { initialValue: this.form.controls.productionDate.value },
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'inventoryBatchForm.pageSubtitleCreate' : 'inventoryBatchForm.pageSubtitleEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryBatchForm.noPermission'), 'add-edit-inventory-batch-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadData();
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasInventoryBatchCreatePermission(this.auth)
      : authHasInventoryBatchViewPermission(this.auth);
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasInventoryBatchCreatePermission(this.auth)
      : authHasInventoryBatchEditPermission(this.auth);
  }

  protected warehouseOptionLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected productOptionLabel(p: ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${name} (${p.code})` : name;
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/inventory/batches');
  }

  protected onFilesSelected(files: FileList | null): void {
    if (!files || files.length === 0) {
      this.selectedAttachmentNames.set([]);
      return;
    }
    this.selectedAttachmentNames.set(Array.from(files).map((f) => f.name));
  }

  protected statusLabel(): string {
    return this.form.controls.isActive.value ? 'نشط' : 'غير نشط';
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.showFieldErrors.set(true);
      return;
    }
    this.showFieldErrors.set(false);

    const raw = this.form.getRawValue();
    this.saving.set(true);
    if (this.isCreate()) {
      this.batchesApi
        .create({
          warehousePublicId: raw.warehousePublicId.trim(),
          productPublicId: raw.productPublicId.trim(),
          batchNo: raw.batchNo.trim(),
          productionDate: raw.productionDate || null,
          expiryDate: raw.expiryDate || null,
          unitCost: Number(raw.unitCost),
        })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (id) => void this.router.navigate(['/app/inventory/batches', id, 'edit'], { replaceUrl: true }),
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.batchesApi
      .update(pid, {
        batchNo: raw.batchNo.trim(),
        productionDate: raw.productionDate || null,
        expiryDate: raw.expiryDate || null,
        unitCost: Number(raw.unitCost),
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('inventoryBatchForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadData(): void {
    this.loading.set(true);
    forkJoin({
      warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      products: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ warehouses, products }) => {
          this.warehouses.set(warehouses);
          this.products.set(products);
          if (!this.isCreate() && this.publicId()) {
            this.loadDetail(this.publicId()!);
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadDetail(publicId: string): void {
    this.loading.set(true);
    this.batchesApi
      .getByPublicId(publicId)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (d) => {
          this.form.patchValue({
            warehousePublicId: d.warehousePublicId,
            productPublicId: d.productPublicId,
            batchNo: d.batchNo,
            productionDate: d.productionDate ?? '',
            expiryDate: d.expiryDate ?? '',
            unitCost: d.unitCost,
            isActive: d.isActive,
          });
          this.variantCode.set(d.productVariantCode);
          this.form.controls.warehousePublicId.disable({ emitEvent: false });
          this.form.controls.productPublicId.disable({ emitEvent: false });
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      const ve = err.validationErrors;
      if (ve) {
        const msgs = Object.values(ve).flatMap((arr) => arr.map((x) => x.message));
        if (msgs.length) {
          return msgs.join(' ');
        }
      }
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('inventoryBatchForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
