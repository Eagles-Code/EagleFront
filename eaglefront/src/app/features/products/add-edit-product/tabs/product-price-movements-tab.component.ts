import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  ProductPriceChangeSource,
  ProductPriceKind,
  type ProductPriceMovementDto,
} from '../../../../core/models/product.model';
import { ProductsService } from '../../../../core/products/products.service';
import { formatPriceForInput } from '../../../../core/products/product-pricing.util';
import { bindProductTabLoad } from './product-tab-load.util';

const PAGE_SIZE = 20;

/** ReferenceEntityType — subset used for price movements */
const ReferenceEntityType = {
  PurchaseInvoice: 2,
  Product: 14,
} as const;

@Component({
  selector: 'app-product-price-movements-tab',
  imports: [TranslatePipe],
  templateUrl: './product-price-movements-tab.component.html',
  styleUrls: ['../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductPriceMovementsTabComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(ProductsService);
  protected readonly i18n = inject(I18nService);

  readonly productPublicId = input.required<string>();

  protected readonly rows = signal<ProductPriceMovementDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly pageNumber = signal(1);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly lang = this.i18n.lang;

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const page = this.pageNumber();
    const size = PAGE_SIZE;
    const from = total === 0 ? 0 : (page - 1) * size + 1;
    const to = Math.min(page * size, total);
    return { from, to, page };
  });

  constructor() {
    bindProductTabLoad(() => this.productPublicId(), () => this.load(1));
  }

  trySave(): void {
    /* read-only tab */
  }

  load(page: number): void {
    this.loading.set(true);
    this.productsApi
      .listPriceMovements(this.productPublicId(), { pageNumber: page, pageSize: PAGE_SIZE })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.rows.set(result.items ?? []);
          this.pageNumber.set(result.pageNumber ?? page);
          this.totalCount.set(result.totalCount ?? 0);
          this.totalPages.set(result.totalPages ?? 0);
        },
        error: () => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
        },
      });
  }

  protected goPage(page: number): void {
    if (page < 1 || page > this.totalPages()) {
      return;
    }
    this.load(page);
  }

  protected formatPrice(value: number): string {
    return formatPriceForInput(value);
  }

  protected formatDate(iso: string): string {
    if (!iso?.trim()) {
      return '—';
    }
    try {
      return new Date(iso).toLocaleString(this.lang() === 'ar' ? 'ar' : 'en');
    } catch {
      return iso;
    }
  }

  protected priceKindKey(kind: number): string {
    return kind === ProductPriceKind.Sale ? 'productForm.priceKindSale' : 'productForm.priceKindPurchase';
  }

  protected changeSourceKey(source: number): string {
    switch (source) {
      case ProductPriceChangeSource.PurchaseInvoice:
        return 'productForm.changeSourcePurchaseInvoice';
      case ProductPriceChangeSource.PurchaseReturn:
        return 'productForm.changeSourcePurchaseReturn';
      default:
        return 'productForm.changeSourceManual';
    }
  }

  protected referenceLabel(row: ProductPriceMovementDto): string {
    if (row.referenceEntityType === ReferenceEntityType.PurchaseInvoice) {
      return this.i18n.translate('productForm.referencePurchaseInvoice', {
        id: row.referenceEntityId,
      });
    }
    if (row.referenceEntityType === ReferenceEntityType.Product) {
      return this.i18n.translate('productForm.referenceProduct');
    }
    return String(row.referenceEntityId || '—');
  }

  protected unitLabel(row: ProductPriceMovementDto): string {
    if (!row.unitPublicId) {
      return this.i18n.translate('productForm.baseUnitPrice');
    }
    return row.unitCode || row.unitPublicId;
  }
}
