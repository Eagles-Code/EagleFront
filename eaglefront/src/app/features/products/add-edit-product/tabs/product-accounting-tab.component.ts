import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { forkJoin, of, switchMap, type Observable } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AccountingSettingsService } from '../../../../core/accounting/accounting-settings.service';
import { AccountsService } from '../../../../core/accounting/accounts.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { AccountLookupDto } from '../../../../core/models/account.model';
import type { AccountingSettingDetailDto } from '../../../../core/models/accounting-setting.model';
import type { ProductAccountsDto } from '../../../../core/models/product.model';
import {
  mergeProductAccountFormValues,
  productAccountsUpsertFromForm,
  productAccountUsesOrgDefault,
} from '../../../../core/products/product-account-defaults.util';
import { OrganizationService } from '../../../../core/organizations/organization.service';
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
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly orgApi = inject(OrganizationService);
  protected readonly i18n = inject(I18nService);

  readonly productPublicId = input.required<string>();
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly accounts = signal<AccountLookupDto[]>([]);
  protected readonly productAccounts = signal<ProductAccountsDto | null>(null);
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);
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
    forkJoin({
      accounts: this.productsApi.getAccounts(this.productPublicId()),
      settings: this.loadAccountingSettings(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ accounts, settings }) => {
          this.productAccounts.set(accounts);
          this.accountingSettings.set(settings);
          this.form.patchValue(mergeProductAccountFormValues(accounts, settings));
        },
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  protected usesOrgDefault(
    field:
      | 'revenueAccountPublicId'
      | 'purchaseAccountPublicId'
      | 'returnRevenueAccountPublicId'
      | 'returnPurchaseAccountPublicId',
  ): boolean {
    const accounts = this.productAccounts();
    const settings = this.accountingSettings();
    if (!accounts) {
      return false;
    }
    return productAccountUsesOrgDefault(field, accounts, settings);
  }

  private loadAccountingSettings(): Observable<AccountingSettingDetailDto | null> {
    return this.orgApi.getLookup().pipe(
      catchError(() => of([])),
      switchMap((orgs) => {
        const orgId = orgs[0]?.publicId?.trim() ?? '';
        if (!orgId) {
          return of(null);
        }
        return this.settingsApi.getByOrganization(orgId).pipe(catchError(() => of(null)));
      }),
    );
  }

  accountLabel(a: AccountLookupDto): string {
    return accountLookupLabel(a, this.lang());
  }

  trySave(): void {
    if (!this.canSave()) {
      this.saveFailed.emit(this.i18n.translate('productForm.errorForbidden'));
      return;
    }
    const v = this.form.getRawValue();
    const payload = productAccountsUpsertFromForm(v, this.accountingSettings());
    this.productsApi
      .upsertAccounts(this.productPublicId(), payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.productAccounts.set({
            inventoryAccountPublicId: payload.inventoryAccountPublicId ?? null,
            revenueAccountPublicId: payload.revenueAccountPublicId ?? null,
            cogsAccountPublicId: payload.cogsAccountPublicId ?? null,
            purchaseAccountPublicId: payload.purchaseAccountPublicId ?? null,
            returnRevenueAccountPublicId: payload.returnRevenueAccountPublicId ?? null,
            returnPurchaseAccountPublicId: payload.returnPurchaseAccountPublicId ?? null,
          });
          this.saved.emit();
        },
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
