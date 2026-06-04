import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { formatInventoryQty } from '../../../core/inventory/product-inventory-qty.util';
import type { ProductDetailDto } from '../../../core/models/product.model';
import { formatPriceForInput } from '../../../core/products/product-pricing.util';
import { productLogoSrc } from '../product.util';

@Component({
  selector: 'app-product-summary-panel',
  imports: [TranslatePipe],
  templateUrl: './product-summary-panel.component.html',
  styleUrls: ['./product-summary-panel.component.scss', './product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductSummaryPanelComponent {
  private readonly i18n = inject(I18nService);

  readonly detail = input<ProductDetailDto | null>(null);
  readonly previewLogoUrl = input<string | null>(null);
  readonly displayName = input('');
  readonly linkedWarehouseCount = input<number | null>(null);
  readonly totalOnHandQty = input<number | null>(null);
  readonly totalInventoryValue = input<number | null>(null);
  readonly inventoryLoading = input(false);

  protected readonly saleEnabled = computed(() => this.detail()?.isActive ?? false);

  protected readonly purchaseEnabled = computed(() => this.detail()?.isActive ?? false);

  protected readonly showInventoryStats = computed(() => {
    const d = this.detail();
    return d != null && d.trackInventory;
  });

  protected formatPrice(value: number): string {
    return formatPriceForInput(value);
  }

  protected formatQty(value: number | null): string {
    if (value === null) {
      return '—';
    }
    const lang = this.i18n.lang() === 'ar' ? 'ar' : 'en';
    return formatInventoryQty(value, lang);
  }

  protected logoSrc(): string | null {
    const preview = this.previewLogoUrl();
    if (preview) {
      return preview;
    }
    return productLogoSrc(this.detail()?.logoUrl ?? null);
  }
}
