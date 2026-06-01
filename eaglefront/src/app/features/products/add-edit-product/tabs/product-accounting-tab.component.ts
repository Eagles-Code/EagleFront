import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AccountsService } from '../../../../core/accounting/accounts.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { AccountLookupDto } from '../../../../core/models/account.model';
import { ProductsService } from '../../../../core/products/products.service';
import { accountLookupLabel } from '../../../accounts/account-tree.util';
import { bindProductTabLoad } from './product-tab-load.util';

@Component({
  selector: 'app-product-accounting-tab',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './product-accounting-tab.component.html',
  styleUrls: ['../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductAccountingTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(ProductsService);
  private readonly accountsApi = inject(AccountsService);
  protected readonly i18n = inject(I18nService);

  readonly productPublicId = input.required<string>();
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly accounts = signal<AccountLookupDto[]>([]);
  protected readonly lang = this.i18n.lang;

  protected readonly form = this.fb.nonNullable.group({
    inventoryAccountPublicId: [''],
    revenueAccountPublicId: [''],
    cogsAccountPublicId: [''],
    purchaseAccountPublicId: [''],
    returnRevenueAccountPublicId: [''],
    returnPurchaseAccountPublicId: [''],
  });

  constructor() {
    bindProductTabLoad(() => this.productPublicId(), () => this.load());
    this.accountsApi
      .lookup(true, true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.accounts.set(items),
        error: () => this.accounts.set([]),
      });
  }

  load(): void {
    this.productsApi
      .getAccounts(this.productPublicId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (a) =>
          this.form.patchValue({
            inventoryAccountPublicId: a.inventoryAccountPublicId ?? '',
            revenueAccountPublicId: a.revenueAccountPublicId ?? '',
            cogsAccountPublicId: a.cogsAccountPublicId ?? '',
            purchaseAccountPublicId: a.purchaseAccountPublicId ?? '',
            returnRevenueAccountPublicId: a.returnRevenueAccountPublicId ?? '',
            returnPurchaseAccountPublicId: a.returnPurchaseAccountPublicId ?? '',
          }),
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  accountLabel(a: AccountLookupDto): string {
    return accountLookupLabel(a, this.lang());
  }

  trySave(): void {
    if (!this.canSave()) {
      return;
    }
    const v = this.form.getRawValue();
    this.productsApi
      .upsertAccounts(this.productPublicId(), {
        inventoryAccountPublicId: v.inventoryAccountPublicId || null,
        revenueAccountPublicId: v.revenueAccountPublicId || null,
        cogsAccountPublicId: v.cogsAccountPublicId || null,
        purchaseAccountPublicId: v.purchaseAccountPublicId || null,
        returnRevenueAccountPublicId: v.returnRevenueAccountPublicId || null,
        returnPurchaseAccountPublicId: v.returnPurchaseAccountPublicId || null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.saved.emit(),
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('productForm.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
