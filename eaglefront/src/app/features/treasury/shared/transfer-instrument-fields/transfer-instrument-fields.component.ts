import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { AccountingSettingDetailDto } from '../../../../core/models/accounting-setting.model';
import type {
  BankAccountLedgerLookupDto,
  ElectronicWalletLedgerLookupDto,
  SafeLedgerLookupDto,
} from '../../../../core/models/ledger-dimension.model';
import { BankAccountsLookupService } from '../../../../core/treasury/bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from '../../../../core/treasury/electronic-wallets-lookup.service';
import {
  resolveDefaultBankPublicId,
  resolveDefaultSafePublicId,
  resolveDefaultWalletPublicId,
  sortWithDefaultFirst,
} from '../../../../core/treasury/payment-method.util';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';
import { PaymentMethod } from '../../../../core/treasury/payment-method.util';
import {
  TRANSFER_KINDS,
  type TransferKind,
  transferKindLabelKey,
} from '../../transfer.util';

@Component({
  selector: 'app-transfer-instrument-fields',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './transfer-instrument-fields.component.html',
  styleUrl: './transfer-instrument-fields.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransferInstrumentFieldsComponent {
  readonly form = input.required<FormGroup>();
  readonly branchPublicId = input('');
  readonly currencyPublicId = input('');
  readonly accountingSettings = input<AccountingSettingDetailDto | null>(null);
  readonly showFieldErrors = input(false);
  readonly autoApplyDefaults = input(true);
  readonly disabled = input(false);

  protected readonly transferKinds = TRANSFER_KINDS;
  protected readonly transferKindLabelKey = transferKindLabelKey;

  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);

  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly wallets = signal<ElectronicWalletLedgerLookupDto[]>([]);

  constructor() {
    effect(() => {
      const branchId = this.branchPublicId()?.trim();
      forkJoin({
        safes: branchId
          ? this.safesApi.lookup(branchId).pipe(catchError(() => of([] as SafeLedgerLookupDto[])))
          : of([] as SafeLedgerLookupDto[]),
        banks: this.banksApi.lookup().pipe(catchError(() => of([] as BankAccountLedgerLookupDto[]))),
        wallets: this.walletsApi.lookup().pipe(catchError(() => of([] as ElectronicWalletLedgerLookupDto[]))),
      })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(({ safes, banks, wallets }) => {
          this.safes.set(safes);
          this.banks.set(banks);
          this.wallets.set(wallets);
          if (this.autoApplyDefaults()) {
            this.applyDefaults(false);
          }
        });
    });
  }

  protected currentKind(): TransferKind {
    return (this.form().controls['transferKind']?.value ?? 'safeToBank') as TransferKind;
  }

  protected setKind(kind: TransferKind): void {
    if (this.disabled()) {
      return;
    }
    this.form().patchValue(
      {
        transferKind: kind,
        fromSafePublicId: '',
        fromBankPublicId: '',
        fromWalletPublicId: '',
        toSafePublicId: '',
        toBankPublicId: '',
        toWalletPublicId: '',
      },
      { emitEvent: false },
    );
    this.applyDefaults(true);
  }

  protected showFromSafe(): boolean {
    const k = this.currentKind();
    return k === 'safeToSafe' || k === 'safeToBank' || k === 'safeToWallet';
  }

  protected showToSafe(): boolean {
    const k = this.currentKind();
    return k === 'safeToSafe' || k === 'bankToSafe' || k === 'walletToSafe';
  }

  protected showFromBank(): boolean {
    const k = this.currentKind();
    return k === 'bankToBank' || k === 'bankToSafe' || k === 'bankToWallet';
  }

  protected showToBank(): boolean {
    const k = this.currentKind();
    return k === 'bankToBank' || k === 'safeToBank' || k === 'walletToBank';
  }

  protected showFromWallet(): boolean {
    const k = this.currentKind();
    return k === 'walletToSafe' || k === 'walletToBank' || k === 'walletToWallet';
  }

  protected showToWallet(): boolean {
    const k = this.currentKind();
    return k === 'safeToWallet' || k === 'bankToWallet' || k === 'walletToWallet';
  }

  protected safesForSelect(): SafeLedgerLookupDto[] {
    const defaultId = resolveDefaultSafePublicId(PaymentMethod.Cash, this.safes());
    return sortWithDefaultFirst(this.safes(), defaultId);
  }

  protected banksForSelect(): BankAccountLedgerLookupDto[] {
    const defaultId = resolveDefaultBankPublicId(PaymentMethod.BankTransfer, this.accountingSettings());
    return sortWithDefaultFirst(this.banks(), defaultId);
  }

  protected walletsForSelect(): ElectronicWalletLedgerLookupDto[] {
    const defaultId = resolveDefaultWalletPublicId(PaymentMethod.Wallet, this.accountingSettings());
    return sortWithDefaultFirst(this.wallets(), defaultId);
  }

  protected safeLabel(row: SafeLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected bankLabel(row: BankAccountLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected walletLabel(row: ElectronicWalletLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  private applyDefaults(force: boolean): void {
    const fg = this.form();
    const kind = this.currentKind();
    const settings = this.accountingSettings();
    const patch: Record<string, string> = {};

    if (this.showFromSafe()) {
      const id = resolveDefaultSafePublicId(PaymentMethod.Cash, this.safes());
      if (id && (force || !String(fg.controls['fromSafePublicId']?.value ?? '').trim())) {
        patch['fromSafePublicId'] = id;
      }
    }
    if (this.showToSafe()) {
      const id = resolveDefaultSafePublicId(PaymentMethod.Cash, this.safes());
      if (id && (force || !String(fg.controls['toSafePublicId']?.value ?? '').trim())) {
        patch['toSafePublicId'] = id;
      }
    }
    if (this.showFromBank()) {
      const id = resolveDefaultBankPublicId(PaymentMethod.BankTransfer, settings);
      if (id && (force || !String(fg.controls['fromBankPublicId']?.value ?? '').trim())) {
        patch['fromBankPublicId'] = id;
      }
    }
    if (this.showToBank()) {
      const id = resolveDefaultBankPublicId(PaymentMethod.BankTransfer, settings);
      if (id && (force || !String(fg.controls['toBankPublicId']?.value ?? '').trim())) {
        patch['toBankPublicId'] = id;
      }
    }
    if (this.showFromWallet()) {
      const id = resolveDefaultWalletPublicId(PaymentMethod.Wallet, settings);
      if (id && (force || !String(fg.controls['fromWalletPublicId']?.value ?? '').trim())) {
        patch['fromWalletPublicId'] = id;
      }
    }
    if (this.showToWallet()) {
      const id = resolveDefaultWalletPublicId(PaymentMethod.Wallet, settings);
      if (id && (force || !String(fg.controls['toWalletPublicId']?.value ?? '').trim())) {
        patch['toWalletPublicId'] = id;
      }
    }

    if (Object.keys(patch).length > 0) {
      fg.patchValue(patch, { emitEvent: false });
    }

    void kind;
  }
}
