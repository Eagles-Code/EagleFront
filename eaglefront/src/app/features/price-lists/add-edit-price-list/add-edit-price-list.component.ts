import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  PRICE_TYPE_VALUES,
  PriceType,
  type PriceListDetailDto,
} from '../../../core/models/price-list.model';
import { PriceListsService } from '../../../core/price-lists/price-lists.service';

@Component({
  selector: 'app-add-edit-price-list',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-price-list.component.html',
  styleUrl: './add-edit-price-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditPriceListComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly priceListsApi = inject(PriceListsService);
  private readonly branchLookup = inject(BranchLookupService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;
  protected readonly priceTypes = PRICE_TYPE_VALUES;

  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    priceType: [PriceType.Retail, Validators.required],
    branchPublicId: [''],
    isDefault: [false],
    startDate: [''],
    endDate: [''],
    isActive: [true],
  });

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'priceListForm.pageTitleCreate' : 'priceListForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'priceListForm.pageSubtitleCreate' : 'priceListForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'priceListForm.breadcrumbCreate' : 'priceListForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('priceListForm.noPermission'), 'add-edit-price-list-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.loadInitial(),
      error: () => this.loadInitial(),
    });

    this.destroyRef.onDestroy(() => {});
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Catalog.PriceList.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Catalog.PriceList.Create')
      : this.auth.hasPermission('Catalog.PriceList.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Catalog.PriceList.Create')
      : this.auth.hasPermission('Catalog.PriceList.View');
  }

  protected priceTypeLabel(type: PriceType): string {
    return this.i18n.translate(`priceListManagement.priceType.${type}`);
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('priceListForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('priceListForm.activityOn')
      : this.i18n.translate('priceListForm.activityOff');
  }

  protected defaultHint(): string {
    return this.form.controls.isDefault.value
      ? this.i18n.translate('priceListForm.defaultOn')
      : this.i18n.translate('priceListForm.defaultOff');
  }

  protected branchDisplayName(b: BranchLookupItem): string {
    return this.i18n.lang() === 'ar' ? b.nameAr || b.nameEn : b.nameEn || b.nameAr;
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/products/price-lists');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    const dateErr = this.validateDates();
    if (dateErr) {
      this.error.set(dateErr);
      return;
    }

    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }

    const raw = this.form.getRawValue();
    const payload = {
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      priceType: Number(raw.priceType) as PriceType,
      branchPublicId: raw.branchPublicId?.trim() ? raw.branchPublicId.trim() : null,
      isDefault: raw.isDefault,
      startDate: raw.startDate?.trim() || null,
      endDate: raw.endDate?.trim() || null,
    };

    this.saving.set(true);
    if (this.isCreate()) {
      this.priceListsApi
        .create(payload)
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/products/price-lists', newId, 'edit'], { replaceUrl: true });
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
    this.priceListsApi
      .update(pid, { ...payload, isActive: raw.isActive })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('priceListForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadInitial(): void {
    this.branchLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.branches.set(items ?? []),
        error: () => this.branches.set([]),
      });

    if (!this.isCreate() && this.publicId() && this.hasViewPermission()) {
      this.loadDetail(this.publicId()!);
    }
  }

  private loadDetail(publicId: string): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.detailLoading.set(true);
    this.priceListsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: PriceListDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({
      code: d.code,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      priceType: d.priceType,
      branchPublicId: d.branchPublicId ?? '',
      isDefault: d.isDefault,
      startDate: d.startDate ?? '',
      endDate: d.endDate ?? '',
      isActive: d.isActive,
    });
    this.form.controls.code.disable({ emitEvent: false });
  }

  private validateDates(): string | null {
    const start = this.form.controls.startDate.value?.trim();
    const end = this.form.controls.endDate.value?.trim();
    if (start && end && end < start) {
      return this.i18n.translate('priceListForm.validation.endBeforeStart');
    }
    return null;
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
      const fromBody = this.validationMessagesFromBody(err.error);
      if (fromBody) {
        return fromBody;
      }
      if (err.status === 403) {
        return this.i18n.translate('priceListForm.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }

  private validationMessagesFromBody(body: unknown): string | null {
    if (!body || typeof body !== 'object') {
      return null;
    }
    const o = body as { validationErrors?: unknown };
    const ve = o.validationErrors;
    if (!ve || typeof ve !== 'object') {
      return null;
    }
    const msgs = Object.values(ve as Record<string, unknown>).flatMap((arr) => {
      if (!Array.isArray(arr)) {
        return [];
      }
      return arr
        .map((x) => (x && typeof x === 'object' && 'message' in x ? String((x as { message: string }).message) : ''))
        .filter(Boolean);
    });
    return msgs.length ? msgs.join(' ') : null;
  }
}
