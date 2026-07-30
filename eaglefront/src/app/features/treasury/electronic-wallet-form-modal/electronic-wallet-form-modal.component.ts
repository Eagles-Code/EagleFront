import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { AuthService } from '../../../core/auth/auth.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountLookupDto } from '../../../core/models/account.model';
import type { ElectronicWalletDetailDto } from '../../../core/models/electronic-wallet.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import {
  ELECTRONIC_WALLET_PERMISSIONS,
  authHasElectronicWalletPermission,
} from '../../../core/treasury/electronic-wallets-permissions';
import { ElectronicWalletsService } from '../../../core/treasury/electronic-wallets.service';
import { formatMoney } from '../../partners/partner.util';
import { resolveElectronicWalletFormError } from '../electronic-wallet.util';

@Component({
  selector: 'app-electronic-wallet-form-modal',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './electronic-wallet-form-modal.component.html',
  styleUrl: './electronic-wallet-form-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ElectronicWalletFormModalComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  readonly publicId = input<string | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly walletsApi = inject(ElectronicWalletsService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly accountsApi = inject(AccountsService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;

  protected readonly catalogLoading = signal(true);
  protected readonly nextCodeLoading = signal(false);
  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);
  protected readonly currentBalance = signal<number | null>(null);
  protected readonly ledgerLabel = signal<string | null>(null);

  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly accounts = signal<AccountLookupDto[]>([]);

  protected readonly isCreate = computed(() => !this.publicId());

  protected readonly titleKey = computed(() =>
    this.isCreate() ? 'electronicWalletForm.titleCreate' : 'electronicWalletForm.titleEdit',
  );

  protected readonly subtitleKey = computed(() =>
    this.isCreate() ? 'electronicWalletForm.subtitleCreate' : 'electronicWalletForm.subtitleEdit',
  );

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    currencyPublicId: ['', [Validators.required]],
    openingBalance: [0, [Validators.min(0)]],
    isActive: [true],
  });

  constructor() {
    effect(() => {
      if (!this.canAccessForm()) {
        toastPermissionWarning(this.toast, this.i18n.translate('electronicWalletForm.noPermission'), 'electronic-wallet-form-modal-perm-0');
      }
    });

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
      this.form.controls.code.disable({ emitEvent: false });
    } else {
      this.form.controls.currencyPublicId.disable({ emitEvent: false });
    }

    this.loadCatalogsAndMaybeDetail();
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('electronicWalletForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('electronicWalletForm.activityOn')
      : this.i18n.translate('electronicWalletForm.activityOff');
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasElectronicWalletPermission(this.auth, ELECTRONIC_WALLET_PERMISSIONS.create)
      : authHasElectronicWalletPermission(this.auth, ELECTRONIC_WALLET_PERMISSIONS.edit);
  }

  protected canAccessForm(): boolean {
    return this.isCreate()
      ? authHasElectronicWalletPermission(this.auth, ELECTRONIC_WALLET_PERMISSIONS.create)
      : authHasElectronicWalletPermission(this.auth, ELECTRONIC_WALLET_PERMISSIONS.view);
  }

  protected currencyLabel(c: CodeLookupItem): string {
    const name = this.lang() === 'en' ? c.nameEn : c.nameAr;
    return c.code ? `${name} (${c.code})` : name;
  }

  protected selectedCurrencyCode(): string {
    const pid = this.form.controls.currencyPublicId.value;
    const c = this.currencies().find((x) => x.publicId === pid);
    return c?.code ?? '';
  }

  protected currentBalanceDisplay(): string {
    const v = this.currentBalance();
    if (v === null) {
      return '—';
    }
    return formatMoney(v, this.lang());
  }

  protected dismiss(): void {
    if (!this.saving()) {
      this.closed.emit();
    }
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
    const nameAr = raw.nameAr.trim();
    const nameEn = raw.nameEn.trim();

    this.saving.set(true);
    if (this.isCreate()) {
      const currencyPublicId = raw.currencyPublicId.trim();
      this.walletsApi
        .create({
          nameAr,
          nameEn,
          currencyPublicId,
          openingBalance: Number(raw.openingBalance) || 0,
        })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => this.saved.emit(),
          error: (err: unknown) => this.error.set(resolveElectronicWalletFormError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.walletsApi
      .update(pid, {
        nameAr,
        nameEn,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('electronicWalletForm.saveSuccess'));
          this.saved.emit();
        },
        error: (err: unknown) => this.error.set(resolveElectronicWalletFormError(err, this.i18n)),
      });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);
    const accounts$ = this.isCreate()
      ? of([] as AccountLookupDto[])
      : this.accountsApi.lookup(true, true).pipe(catchError(() => of([] as AccountLookupDto[])));
    const canPreviewCode =
      this.isCreate() && authHasElectronicWalletPermission(this.auth, ELECTRONIC_WALLET_PERMISSIONS.view);
    if (canPreviewCode) {
      this.nextCodeLoading.set(true);
    }
    const nextCode$ = canPreviewCode
      ? this.walletsApi.getNextCode().pipe(
          catchError((err: unknown) => {
            this.error.set(resolveElectronicWalletFormError(err, this.i18n));
            return of(null);
          }),
        )
      : of(null);
    forkJoin({
      currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([] as CodeLookupItem[]))),
      accounts: accounts$,
      nextCode: nextCode$,
    })
      .pipe(
        finalize(() => {
          this.catalogLoading.set(false);
          this.nextCodeLoading.set(false);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ currencies, accounts, nextCode }) => {
          this.currencies.set(currencies);
          this.accounts.set(accounts);
          if (nextCode?.suggestedCode?.trim()) {
            this.patchSuggestedCode(nextCode.suggestedCode.trim());
          }
          const pid = this.publicId();
          if (pid && this.canAccessForm()) {
            this.loadDetail(pid);
          }
        },
        error: (err: unknown) => this.error.set(resolveElectronicWalletFormError(err, this.i18n)),
      });
  }

  private patchSuggestedCode(code: string): void {
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code });
    this.form.controls.code.disable({ emitEvent: false });
  }

  private loadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.walletsApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(resolveElectronicWalletFormError(err, this.i18n)),
      });
  }

  private patchFromDetail(d: ElectronicWalletDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.controls.openingBalance.enable({ emitEvent: false });
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      currencyPublicId: normalizeGuidString(d.currencyPublicId) || d.currencyPublicId,
      openingBalance: d.openingBalance,
      isActive: d.isActive,
    });
    this.form.controls.openingBalance.disable({ emitEvent: false });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
    this.currentBalance.set(d.currentBalance);
    this.applyLedgerLabel(d.ledgerAccountPublicId, d.ledgerAccountCode);
  }

  private applyLedgerLabel(ledgerPid: string | null, ledgerCode: string | null): void {
    if (!ledgerPid && !ledgerCode) {
      this.ledgerLabel.set(this.i18n.translate('electronicWalletForm.ledgerAccountNone'));
      return;
    }
    const pid = ledgerPid ? normalizeGuidString(ledgerPid) || ledgerPid : '';

    const fromLookup = pid
      ? this.accounts().find((a) => normalizeGuidString(a.publicId) === pid)
      : undefined;
    if (fromLookup) {
      this.ledgerLabel.set(this.formatLedgerLabel(fromLookup.code, fromLookup.nameAr, fromLookup.nameEn));
      return;
    }

    this.ledgerLabel.set(ledgerCode ?? pid ?? this.i18n.translate('electronicWalletForm.ledgerAccountNone'));

    if (!pid) {
      return;
    }
    this.accountsApi
      .getByPublicId(pid)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((acc) => {
        if (acc) {
          this.ledgerLabel.set(this.formatLedgerLabel(acc.code, acc.nameAr, acc.nameEn));
        }
      });
  }

  private formatLedgerLabel(code: string | null, nameAr: string | null, nameEn: string | null): string {
    const name = (this.lang() === 'en' ? nameEn : nameAr)?.trim() || '';
    const trimmedCode = code?.trim() || '';
    if (trimmedCode && name) {
      return `${trimmedCode} - ${name}`;
    }
    return trimmedCode || name || this.i18n.translate('electronicWalletForm.ledgerAccountNone');
  }
}

