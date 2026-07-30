import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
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
import { catchError, finalize } from 'rxjs/operators';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { AuthService } from '../../../core/auth/auth.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountLookupDto } from '../../../core/models/account.model';
import type { DocumentAccountingMappingDocumentTypeDto } from '../../../core/models/document-accounting-mapping.model';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS,
  authHasDocumentAccountingMappingPermission,
} from '../../../core/accounting/document-accounting-mappings-permissions';
import { DocumentAccountingMappingsService } from '../../../core/accounting/document-accounting-mappings.service';
import { accountLookupLabel } from '../../accounts/account-tree.util';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { resolveDocumentAccountingMappingError } from '../document-accounting-mapping.util';

const ACCOUNT_FIELDS = [
  'revenueAccountPublicId',
  'expenseAccountPublicId',
  'inventoryAccountPublicId',
  'taxAccountPublicId',
  'discountAccountPublicId',
  'receivableAccountPublicId',
  'payableAccountPublicId',
  'cogsAccountPublicId',
  'assetAccountPublicId',
  'accumulatedDepreciationAccountPublicId',
  'depreciationExpenseAccountPublicId',
] as const;

@Component({
  selector: 'app-add-edit-document-accounting-mapping',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-document-accounting-mapping.component.html',
  styleUrl: './add-edit-document-accounting-mapping.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditDocumentAccountingMappingComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(DocumentAccountingMappingsService);
  private readonly accountsApi = inject(AccountsService);
  private readonly branchLookup = inject(BranchLookupService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;
  protected readonly accountFields = ACCOUNT_FIELDS;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly documentTypes = signal<DocumentAccountingMappingDocumentTypeDto[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly accounts = signal<AccountLookupDto[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    documentType: ['', [Validators.required]],
    branchPublicId: [''],
    priority: [2, [Validators.required, Validators.min(1)]],
    isActive: [true],
    revenueAccountPublicId: [''],
    expenseAccountPublicId: [''],
    inventoryAccountPublicId: [''],
    taxAccountPublicId: [''],
    discountAccountPublicId: [''],
    receivableAccountPublicId: [''],
    payableAccountPublicId: [''],
    cogsAccountPublicId: [''],
    assetAccountPublicId: [''],
    accumulatedDepreciationAccountPublicId: [''],
    depreciationExpenseAccountPublicId: [''],
  });

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate()
      ? 'documentAccountingMappingForm.pageSubtitleCreate'
      : 'documentAccountingMappingForm.pageSubtitleEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('documentAccountingMappingManagement.noPermission'), 'add-edit-document-accounting-mapping-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
  }

  protected accountLabel(a: AccountLookupDto): string {
    return accountLookupLabel(a, this.lang());
  }

  protected branchLabel(b: BranchLookupItem): string {
    return branchLookupLabel(b, this.lang());
  }

  protected documentTypeLabel(code: string): string {
    const dt = this.documentTypes().find((d) => d.code === code);
    if (!dt) {
      return code;
    }
    return this.lang() === 'en' ? dt.labelEn || code : dt.labelAr || code;
  }

  protected fieldLabelKey(field: string): string {
    return `documentAccountingMappingForm.${field}`;
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasDocumentAccountingMappingPermission(this.auth, DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS.create)
      : authHasDocumentAccountingMappingPermission(this.auth, DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS.edit);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasDocumentAccountingMappingPermission(this.auth, DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS.create)
      : authHasDocumentAccountingMappingPermission(this.auth, DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS.view);
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/document-accounting-mappings');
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
    const payload = {
      documentType: raw.documentType.trim(),
      branchPublicId: raw.branchPublicId.trim() || null,
      priority: raw.priority,
      revenueAccountPublicId: raw.revenueAccountPublicId.trim() || null,
      expenseAccountPublicId: raw.expenseAccountPublicId.trim() || null,
      inventoryAccountPublicId: raw.inventoryAccountPublicId.trim() || null,
      taxAccountPublicId: raw.taxAccountPublicId.trim() || null,
      discountAccountPublicId: raw.discountAccountPublicId.trim() || null,
      receivableAccountPublicId: raw.receivableAccountPublicId.trim() || null,
      payableAccountPublicId: raw.payableAccountPublicId.trim() || null,
      cogsAccountPublicId: raw.cogsAccountPublicId.trim() || null,
      assetAccountPublicId: raw.assetAccountPublicId.trim() || null,
      accumulatedDepreciationAccountPublicId: raw.accumulatedDepreciationAccountPublicId.trim() || null,
      depreciationExpenseAccountPublicId: raw.depreciationExpenseAccountPublicId.trim() || null,
    };

    this.saving.set(true);
    if (this.isCreate()) {
      this.api
        .create(payload)
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/document-accounting-mappings', newId, 'edit'], {
              replaceUrl: true,
            });
          },
          error: (err: unknown) => this.error.set(resolveDocumentAccountingMappingError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.api
      .update(pid, { ...payload, isActive: raw.isActive })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('documentAccountingMappingForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(resolveDocumentAccountingMappingError(err, this.i18n)),
      });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);
    forkJoin({
      documentTypes: this.api.listDocumentTypes().pipe(catchError(() => of([]))),
      branches: this.branchLookup.getLookup().pipe(catchError(() => of([]))),
      accounts: this.accountsApi.lookup(true, false).pipe(catchError(() => of([] as AccountLookupDto[]))),
    })
      .pipe(finalize(() => this.catalogLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ documentTypes, branches, accounts }) => {
          this.documentTypes.set(documentTypes);
          this.branches.set(branches);
          this.accounts.set(accounts);
          if (!this.isCreate() && this.publicId() && this.canAccessPage()) {
            this.loadDetail(this.publicId()!);
          }
        },
        error: (err: unknown) => this.error.set(resolveDocumentAccountingMappingError(err, this.i18n)),
      });
  }

  private loadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.form.controls.isActive.enable({ emitEvent: false });
          this.form.patchValue({
            documentType: d.documentType,
            branchPublicId: d.branchPublicId ?? '',
            priority: d.priority,
            isActive: d.isActive,
            revenueAccountPublicId: d.revenueAccountPublicId ?? '',
            expenseAccountPublicId: d.expenseAccountPublicId ?? '',
            inventoryAccountPublicId: d.inventoryAccountPublicId ?? '',
            taxAccountPublicId: d.taxAccountPublicId ?? '',
            discountAccountPublicId: d.discountAccountPublicId ?? '',
            receivableAccountPublicId: d.receivableAccountPublicId ?? '',
            payableAccountPublicId: d.payableAccountPublicId ?? '',
            cogsAccountPublicId: d.cogsAccountPublicId ?? '',
            assetAccountPublicId: d.assetAccountPublicId ?? '',
            accumulatedDepreciationAccountPublicId: d.accumulatedDepreciationAccountPublicId ?? '',
            depreciationExpenseAccountPublicId: d.depreciationExpenseAccountPublicId ?? '',
          });
        },
        error: (err: unknown) => this.error.set(resolveDocumentAccountingMappingError(err, this.i18n)),
      });
  }
}
