import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { FixedAssetsService } from '../../../core/fixed-assets/fixed-assets.service';
import type { FixedAssetListItemDto } from '../../../core/fixed-assets/fixed-asset.model';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { resolveWorkCenterErrorKey } from '../../../core/manufacturing/work-center-error.util';
import type { WorkCenterDetailDto } from '../../../core/manufacturing/work-center.model';
import {
  authHasWorkCenterCreatePermission,
  authHasWorkCenterEditPermission,
  authHasWorkCenterViewPermission,
} from '../../../core/manufacturing/work-center-permissions';
import { WorkCentersService } from '../../../core/manufacturing/work-centers.service';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';

@Component({
  selector: 'app-add-edit-work-center',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-work-center.component.html',
  styleUrl: './add-edit-work-center.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditWorkCenterComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly workCentersApi = inject(WorkCentersService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly fixedAssetsApi = inject(FixedAssetsService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly assetsLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);
  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly assets = signal<FixedAssetListItemDto[]>([]);
  protected readonly assetSearch = signal('');

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', [Validators.required]],
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    hourlyLaborRate: [0, [Validators.required, Validators.min(0)]],
    hourlyOverheadRate: [0, [Validators.required, Validators.min(0)]],
    capacityHoursPerDay: [8, [Validators.required, Validators.min(0.1), Validators.max(24)]],
    linkedMaintenanceAssetPublicId: [''],
    isActive: [true],
  });

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'manufacturingWorkCenterForm.pageTitleCreate' : 'manufacturingWorkCenterForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'manufacturingWorkCenterForm.pageSubtitleCreate' : 'manufacturingWorkCenterForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'manufacturingWorkCenterForm.breadcrumbCreate' : 'manufacturingWorkCenterForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingWorkCenterForm.noPermission'), 'add-edit-work-center-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
    } else {
      this.form.controls.branchPublicId.disable({ emitEvent: false });
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
    this.watchBranchAndAssetSearch();
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('manufacturingWorkCenterForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('manufacturingWorkCenterForm.activityOn')
      : this.i18n.translate('manufacturingWorkCenterForm.activityOff');
  }

  protected assetLabel(asset: FixedAssetListItemDto): string {
    const name = this.i18n.lang() === 'en' ? asset.nameEn : asset.nameAr;
    return `${asset.code} — ${name}`;
  }

  protected hasViewPermission(): boolean {
    return authHasWorkCenterViewPermission(this.auth);
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasWorkCenterCreatePermission(this.auth)
      : authHasWorkCenterEditPermission(this.auth);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasWorkCenterCreatePermission(this.auth)
      : authHasWorkCenterViewPermission(this.auth);
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/manufacturing/work-centers');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }

    const raw = this.form.getRawValue();
    const linkedAsset = raw.linkedMaintenanceAssetPublicId?.trim();
    const payloadBase = {
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      hourlyLaborRate: Number(raw.hourlyLaborRate),
      hourlyOverheadRate: Number(raw.hourlyOverheadRate),
      capacityHoursPerDay: Number(raw.capacityHoursPerDay),
      linkedMaintenanceAssetPublicId: linkedAsset ? normalizeGuidString(linkedAsset) || linkedAsset : null,
      isActive: raw.isActive,
    };

    this.saving.set(true);
    if (this.isCreate()) {
      const branchPublicId = normalizeGuidString(raw.branchPublicId);
      if (!branchPublicId) {
        this.saving.set(false);
        this.error.set(this.i18n.translate('manufacturingWorkCenterForm.validation.branchRequired'));
        return;
      }
      this.workCentersApi
        .create({ ...payloadBase, branchPublicId })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/manufacturing/work-centers', newId, 'edit'], { replaceUrl: true });
          },
          error: (err: unknown) => this.error.set(this.resolveError(err)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.workCentersApi
      .update(pid, payloadBase)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('manufacturingWorkCenterForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);
    this.branchLookup
      .getLookup()
      .pipe(
        catchError(() => of([] as BranchLookupItem[])),
        finalize(() => this.catalogLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (list) => {
          this.branches.set(list);
          if (!this.isCreate() && this.publicId() && this.hasViewPermission()) {
            this.loadDetail(this.publicId()!);
          } else if (this.isCreate() && list.length === 1) {
            this.form.controls.branchPublicId.setValue(list[0]!.publicId);
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private watchBranchAndAssetSearch(): void {
    this.form.controls.branchPublicId.valueChanges
      .pipe(
        debounceTime(200),
        distinctUntilChanged(),
        switchMap((branchPublicId) => {
          const branchId = normalizeGuidString(branchPublicId);
          if (!branchId) {
            this.assets.set([]);
            return of(null);
          }
          this.assetsLoading.set(true);
          return this.fixedAssetsApi
            .listPaged({
              pageNumber: 1,
              pageSize: 50,
              branchPublicId: branchId,
              search: this.assetSearch().trim() || null,
            })
            .pipe(
              catchError(() => of({ items: [] as FixedAssetListItemDto[] })),
              finalize(() => this.assetsLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result) {
          this.assets.set(result.items ?? []);
        }
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.detailLoading.set(true);
    this.workCentersApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: WorkCenterDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.patchValue({
      branchPublicId: d.branchPublicId,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      hourlyLaborRate: d.hourlyLaborRate,
      hourlyOverheadRate: d.hourlyOverheadRate,
      capacityHoursPerDay: d.capacityHoursPerDay,
      linkedMaintenanceAssetPublicId: d.linkedMaintenanceAssetPublicId ?? '',
      isActive: d.isActive,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
    this.loadAssetsForBranch(d.branchPublicId);
  }

  private loadAssetsForBranch(branchPublicId: string): void {
    const branchId = normalizeGuidString(branchPublicId);
    if (!branchId) {
      this.assets.set([]);
      return;
    }
    this.assetsLoading.set(true);
    this.fixedAssetsApi
      .listPaged({ pageNumber: 1, pageSize: 50, branchPublicId: branchId })
      .pipe(
        catchError(() => of({ items: [] as FixedAssetListItemDto[] })),
        finalize(() => this.assetsLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => this.assets.set(result.items ?? []));
  }

  private resolveError(err: unknown): string {
    const key = resolveWorkCenterErrorKey(err);
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('manufacturingWorkCenterForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
