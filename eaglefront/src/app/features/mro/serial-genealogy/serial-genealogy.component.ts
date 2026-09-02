import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { SerialGenealogyTraceItemDto } from '../../../core/mro/teardown-order.model';
import { authHasTeardownOrderViewPermission } from '../../../core/mro/teardown-order-permissions';
import { resolveTeardownOrderError } from '../../../core/mro/teardown-order-error.util';
import { TeardownOrdersService } from '../../../core/mro/teardown-orders.service';
import {
  filterOpeningBalanceProducts,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../core/products/products.service';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import { formatTeardownDate } from '../teardown-order.util';

@Component({
  selector: 'app-serial-genealogy',
  imports: [ReactiveFormsModule, TranslatePipe,
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './serial-genealogy.component.html',
  styleUrls: ['./serial-genealogy.component.scss', '../_mro-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SerialGenealogyComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly api = inject(TeardownOrdersService);
  private readonly productsApi = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly bootLoading = signal(true);
  protected readonly events = signal<SerialGenealogyTraceItemDto[]>([]);
  protected readonly productSearch = signal('');
  protected readonly productCatalog = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productPickerOpen = signal(false);
  protected readonly selectedProduct = signal<OpeningBalanceProductOption | null>(null);

  protected readonly filteredProductSuggestions = computed(() => {
    const q = this.productSearch().trim();
    if (!q) return [];
    return filterOpeningBalanceProducts(this.productCatalog(), q, 20);
  });

  protected readonly form = this.fb.nonNullable.group({
    serialNo: ['', Validators.required],
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('serialGenealogy.noPermission'), 'serial-genealogy-perm-0');
      }
    });

    this.productsApi
      .lookup({ includeInactive: false })
      .pipe(
        catchError(() => of([])),
        finalize(() => this.bootLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.productCatalog.set(items.map((p) => toOpeningBalanceProductOption(p))));
  }

  protected hasViewPermission(): boolean {
    return authHasTeardownOrderViewPermission(this.auth);
  }

  protected localizedName(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en || ar : ar || en;
  }

  protected productLabel(p: OpeningBalanceProductOption): string {
    return `${p.code} — ${this.localizedName(p.nameAr, p.nameEn)}`;
  }

  protected formatDate(dateLike: string): string {
    return formatTeardownDate(this.i18n, dateLike);
  }

  protected eventTitle(item: SerialGenealogyTraceItemDto): string {
    return this.i18n.lang() === 'en' ? item.titleEn || item.titleAr : item.titleAr || item.titleEn;
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productPickerOpen.set(true);
    if (!value.trim()) {
      this.selectedProduct.set(null);
    }
  }

  protected onProductSearchBlur(): void {
    setTimeout(() => this.productPickerOpen.set(false), 150);
  }

  protected selectProduct(option: OpeningBalanceProductOption): void {
    this.selectedProduct.set(option);
    this.productSearch.set(this.productLabel(option));
    this.productPickerOpen.set(false);
  }

  protected search(): void {
    const product = this.selectedProduct();
    if (!product) {
      this.error.set(this.i18n.translate('serialGenealogy.validationProductRequired'));
      return;
    }
    if (this.form.invalid) {
      this.error.set(this.i18n.translate('serialGenealogy.validationSerialRequired'));
      return;
    }
    this.loading.set(true);
    this.api
      .getGenealogy(product.publicId, this.form.controls.serialNo.value)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.events.set(items ?? []),
        error: (err) => {
          this.events.set([]);
          this.error.set(resolveTeardownOrderError(err, this.i18n));
        },
      });
  }
}
