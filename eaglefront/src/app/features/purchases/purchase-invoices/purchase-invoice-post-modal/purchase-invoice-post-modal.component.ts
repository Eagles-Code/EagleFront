import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  PurchaseSettlementTerms,
  type PurchaseSettlementTermsValue,
} from '../../../../core/purchases/purchase-invoice.model';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';
import type { SafeLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';

export interface PurchaseInvoicePostConfirm {
  settlementTerms: PurchaseSettlementTermsValue;
  paymentSafePublicId: string | null;
}

@Component({
  selector: 'app-purchase-invoice-post-modal',
  imports: [ReactiveFormsModule, TranslatePipe, DecimalPipe, FormFieldFooterComponent],
  templateUrl: './purchase-invoice-post-modal.component.html',
  styleUrl: './purchase-invoice-post-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseInvoicePostModalComponent {
  readonly netTotal = input.required<number>();
  readonly currencyCode = input.required<string>();
  readonly branchPublicId = input.required<string>();
  readonly initialSettlementTerms = input<PurchaseSettlementTermsValue>(PurchaseSettlementTerms.Cash);
  readonly initialSafeId = input<string | null>(null);

  readonly cancelled = output<void>();
  readonly confirmed = output<PurchaseInvoicePostConfirm>();

  protected readonly PurchaseSettlementTerms = PurchaseSettlementTerms;

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly safesApi = inject(SafesLookupService);

  protected readonly safesLoading = signal(false);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly showFieldErrors = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    settlementTerms: [PurchaseSettlementTerms.Cash as PurchaseSettlementTermsValue, Validators.required],
    paymentSafePublicId: [''],
  });

  protected readonly isCash = computed(
    () => this.form.controls.settlementTerms.value === PurchaseSettlementTerms.Cash,
  );

  constructor() {
    effect(() => {
      const branchId = this.branchPublicId();
      const initialTerms = this.initialSettlementTerms();
      const initialSafe = this.initialSafeId()?.trim() ?? '';
      this.form.patchValue(
        {
          settlementTerms: initialTerms,
          paymentSafePublicId: initialSafe,
        },
        { emitEvent: false },
      );
      if (!branchId?.trim()) {
        this.safes.set([]);
        return;
      }
      this.safesLoading.set(true);
      this.safesApi
        .lookup(branchId)
        .pipe(
          catchError(() => of([] as SafeLedgerLookupDto[])),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (items) => {
            this.safes.set(items);
            this.safesLoading.set(false);
          },
          error: () => this.safesLoading.set(false),
        });
    });

    this.form.controls.settlementTerms.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((terms) => {
        if (terms === PurchaseSettlementTerms.Credit) {
          this.form.controls.paymentSafePublicId.setValue('');
        }
      });
  }

  protected safeLabel(row: SafeLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected dismiss(): void {
    this.cancelled.emit();
  }

  protected confirm(): void {
    this.showFieldErrors.set(true);
    const terms = this.form.controls.settlementTerms.value;
    const safeId = this.form.controls.paymentSafePublicId.value.trim() || null;
    if (terms === PurchaseSettlementTerms.Cash && !safeId) {
      this.form.controls.paymentSafePublicId.markAsTouched();
      this.form.controls.paymentSafePublicId.setErrors({ required: true });
      return;
    }
    this.confirmed.emit({
      settlementTerms: terms,
      paymentSafePublicId: terms === PurchaseSettlementTerms.Cash ? safeId : null,
    });
  }
}
