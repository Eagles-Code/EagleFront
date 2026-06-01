import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProductDetailDto } from '../../../core/models/product.model';
import { productLogoSrc } from '../product.util';

@Component({
  selector: 'app-product-summary-panel',
  imports: [TranslatePipe],
  templateUrl: './product-summary-panel.component.html',
  styleUrls: ['./product-summary-panel.component.scss', './product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductSummaryPanelComponent {
  readonly detail = input<ProductDetailDto | null>(null);
  readonly previewLogoUrl = input<string | null>(null);
  readonly displayName = input('');

  protected readonly warehouseCount = computed(() => 0);

  protected readonly saleEnabled = computed(() => this.detail()?.isActive ?? false);

  protected readonly purchaseEnabled = computed(() => this.detail()?.isActive ?? false);

  protected logoSrc(): string | null {
    const preview = this.previewLogoUrl();
    if (preview) {
      return preview;
    }
    return productLogoSrc(this.detail()?.logoUrl ?? null);
  }
}
