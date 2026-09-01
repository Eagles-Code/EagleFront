import { ToastService } from '../../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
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
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, map, switchMap } from 'rxjs/operators';
import { of } from 'rxjs';
import { BranchesService } from '../../../../core/branches/branches.service';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import { AuthService } from '../../../../core/auth/auth.service';
import { AppDateInputComponent } from '../../../../core/forms';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { revealFormValidationErrors } from '../../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { authHasInventoryCountCreatePermission } from '../../../../core/inventory/inventory-count-session-permissions';
import { InventoryCountSessionsService } from '../../../../core/inventory/inventory-count-sessions.service';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { WarehouseUsageType } from '../../../../core/models/warehouse.model';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import { resolveInventoryCountSessionError } from '../inventory-count-session-error.util';

@Component({
  selector: 'app-create-inventory-count-session',
  imports: [TranslatePipe, ReactiveFormsModule, RouterLink, FormFieldFooterComponent,
    AppDateInputComponent,
  ],
  templateUrl: './create-inventory-count-session.component.html',
  styleUrl: './create-inventory-count-session.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateInventoryCountSessionComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly branchesApi = inject(BranchesService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly sessionsApi = inject(InventoryCountSessionsService);
  protected readonly i18n = inject(I18nService);

  protected readonly saving = signal(false);
  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly warehousesForBranch = signal<WarehouseLookupItem[]>([]);
  protected readonly warehousesLoading = signal(false);
  protected readonly selectedBranchPublicId = signal('');
  protected readonly showFieldErrors = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    warehousePublicId: ['', Validators.required],
    nameAr: ['', Validators.required],
    nameEn: ['', Validators.required],
    countDate: [this.todayIso(), Validators.required],
  });

  protected readonly warehouseSelectDisabled = computed(
    () => !this.selectedBranchPublicId() || this.warehousesLoading(),
  );

  constructor() {
    this.branchesApi
      .listPaged({ pageNumber: 1, pageSize: 200, includeInactive: false })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.branches.set(res.items ?? []),
        error: () => this.branches.set([]),
      });

    this.form.controls.branchPublicId.valueChanges
      .pipe(
        switchMap((branchId) => {
          const normalized = normalizeGuidString(branchId) || branchId.trim();
          this.selectedBranchPublicId.set(normalized);
          this.form.controls.warehousePublicId.setValue('', { emitEvent: false });
          if (!normalized) {
            this.warehousesForBranch.set([]);
            this.warehousesLoading.set(false);
            return of([]);
          }
          this.warehousesLoading.set(true);
          return this.warehousesApi.lookup({ branchPublicId: normalized, includeInactive: false }).pipe(
            catchError(() =>
              this.warehousesApi.listPaged({ pageNumber: 1, pageSize: 500, includeInactive: false }).pipe(
                map((res) =>
                  (res.items ?? [])
                    .filter((w) => normalizeGuidString(w.branchPublicId) === normalized)
                    .map(
                      (w): WarehouseLookupItem => ({
                        publicId: w.publicId,
                        code: w.code,
                        nameAr: w.nameAr,
                        nameEn: w.nameEn,
                        branchPublicId: w.branchPublicId,
                        usageType: w.usageType ?? WarehouseUsageType.General,
                      }),
                    ),
                ),
                catchError(() => of([] as WarehouseLookupItem[])),
              ),
            ),
            finalize(() => this.warehousesLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((list) => this.warehousesForBranch.set(list));
  }

  protected hasPermission(): boolean {
    return authHasInventoryCountCreatePermission(this.auth);
  }

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected submit(): void {
    if (!this.hasPermission()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    this.showFieldErrors.set(false);
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.sessionsApi
      .create({
        branchPublicId: v.branchPublicId,
        warehousePublicId: v.warehousePublicId,
        nameAr: v.nameAr.trim(),
        nameEn: v.nameEn.trim(),
        countDate: new Date(v.countDate).toISOString(),
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (publicId) => void this.router.navigate(['/app/inventory/count-sessions', publicId]),
        error: (err) => this.error.set(resolveInventoryCountSessionError(err, this.i18n)),
      });
  }

  private todayIso(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
