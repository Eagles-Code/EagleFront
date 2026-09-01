import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize, startWith } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { entityNameValidators } from '../../../core/forms/entity-name.validators';
import { codeValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  SequenceResetPolicy,
  type SequenceDetailDto,
  type SequenceEntityLookupItem,
  type SequenceResetPolicyValue,
} from '../../../core/models/sequence.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { buildSequencePreview, formatPaddingHint } from '../../../core/sequences/sequence-preview.util';
import { SequencesService } from '../../../core/sequences/sequences.service';

@Component({
  selector: 'app-add-edit-sequence',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-sequence.component.html',
  styleUrl: './add-edit-sequence.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditSequenceComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly sequencesApi = inject(SequencesService);
  private readonly branchLookup = inject(BranchLookupService);

  protected readonly SequenceResetPolicy = SequenceResetPolicy;
  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);

  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly entities = signal<SequenceEntityLookupItem[]>([]);
  protected readonly previewText = signal('');

  protected readonly form = this.fb.nonNullable.group({
    code: ['', codeValidators()],
    entityName: ['', [Validators.required]],
    nameAr: ['', entityNameValidators()],
    nameEn: ['', entityNameValidators()],
    branchPublicId: [''],
    currentValue: [1, [Validators.required, Validators.min(0)]],
    incrementBy: [1, [Validators.required, Validators.min(1)]],
    paddingLength: [6, [Validators.required, Validators.min(0), Validators.max(32)]],
    resetPolicy: [SequenceResetPolicy.None as SequenceResetPolicyValue],
    isActive: [true],
  });

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'sequenceForm.pageTitleCreate' : 'sequenceForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'sequenceForm.pageSubtitleCreate' : 'sequenceForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'sequenceForm.breadcrumbCreate' : 'sequenceForm.breadcrumbEdit',
  );

  protected readonly previewMeta = computed(() => {
    const v = this.form.getRawValue();
    return {
      value: v.currentValue,
      length: v.paddingLength,
    };
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('sequenceForm.noPermission'), 'add-edit-sequence-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
    }

    this.form.valueChanges
      .pipe(startWith(this.form.getRawValue()), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.updatePreview());

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('sequenceForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('sequenceForm.activityOn')
      : this.i18n.translate('sequenceForm.activityOff');
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Sequence.View');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Core.Sequence.Create')
      : this.auth.hasPermission('Core.Sequence.Edit');
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.auth.hasPermission('Core.Sequence.Create')
      : this.auth.hasPermission('Core.Sequence.View');
  }

  protected selectResetPolicy(policy: SequenceResetPolicyValue): void {
    this.form.controls.resetPolicy.setValue(policy);
    this.form.controls.resetPolicy.markAsTouched();
  }

  protected isResetSelected(policy: SequenceResetPolicyValue): boolean {
    return this.form.controls.resetPolicy.value === policy;
  }

  protected entityLabel(e: SequenceEntityLookupItem): string {
    return this.lang() === 'en' ? e.nameEn : e.nameAr;
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected paddingHint(): string {
    return formatPaddingHint(this.form.controls.paddingLength.value);
  }

  protected cancel(): void {
    const pid = this.publicId();
    if (pid && !this.isCreate()) {
      void this.router.navigate(['/app/sequences', pid]);
      return;
    }
    void this.router.navigateByUrl('/app/sequences');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const branch = raw.branchPublicId.trim();
    const payload = {
      code: raw.code.trim(),
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      entityName: raw.entityName.trim(),
      branchPublicId: branch ? branch : null,
      currentValue: Number(raw.currentValue),
      incrementBy: Number(raw.incrementBy),
      paddingLength: Number(raw.paddingLength),
      resetPolicy: raw.resetPolicy,
    };

    this.saving.set(true);
    if (this.isCreate()) {
      this.sequencesApi
        .create(payload)
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/sequences', newId], { replaceUrl: true });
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
    this.sequencesApi
      .update(pid, { ...payload, isActive: raw.isActive })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('sequenceForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);    forkJoin({
      branches: this.branchLookup.getLookup().pipe(catchError(() => of([] as BranchLookupItem[]))),
      entities: this.sequencesApi.getEntities().pipe(catchError(() => of([] as SequenceEntityLookupItem[]))),
    })
      .pipe(finalize(() => this.catalogLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ branches, entities }) => {
          this.branches.set(branches);
          this.entities.set(entities);
          if (!this.isCreate() && this.publicId() && this.hasViewPermission()) {
            this.loadDetail(this.publicId()!);
          } else {
            this.updatePreview();
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.detailLoading.set(true);
    this.sequencesApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private patchFromDetail(d: SequenceDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.patchValue({
      code: d.code,
      entityName: d.entityName,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      branchPublicId: normalizeGuidString(d.branchPublicId ?? '') || '',
      currentValue: d.currentValue,
      incrementBy: d.incrementBy,
      paddingLength: d.paddingLength,
      resetPolicy: d.resetPolicy,
      isActive: d.isActive,
    });
    this.updatePreview();
  }

  private updatePreview(): void {
    const raw = this.form.getRawValue();
    this.previewText.set(
      buildSequencePreview({
        code: raw.code,
        currentValue: Number(raw.currentValue) || 0,
        paddingLength: Number(raw.paddingLength) || 0,
        resetPolicy: raw.resetPolicy,
      }),
    );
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
        return this.i18n.translate('sequenceForm.errorForbidden');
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
