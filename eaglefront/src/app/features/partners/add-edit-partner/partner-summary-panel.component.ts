import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { PartnerDetailDto } from '../../../core/models/partner.model';
import { formatMoney, partnerOpeningBalanceLabel, partnerTypeLabel } from '../partner.util';

@Component({
  selector: 'app-partner-summary-panel',
  imports: [TranslatePipe],
  templateUrl: './partner-summary-panel.component.html',
  styleUrls: [
    './partner-summary-panel.component.scss',
    '../../products/add-edit-product/product-form.shared.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnerSummaryPanelComponent {
  private readonly i18n = inject(I18nService);

  readonly detail = input<PartnerDetailDto | null>(null);
  readonly displayName = input('');

  protected readonly lang = computed(() => this.i18n.lang());

  protected typeLabel(): string {
    const d = this.detail();
    if (!d) {
      return '—';
    }
    return partnerTypeLabel(d.partnerType, this.i18n);
  }

  protected salesDisplay(): string {
    return formatMoney(0, this.lang());
  }

  protected openingBalanceDisplay(): string {
    const d = this.detail();
    if (!d) {
      return formatMoney(0, this.lang());
    }
    return partnerOpeningBalanceLabel(d, this.i18n, this.lang());
  }
}
