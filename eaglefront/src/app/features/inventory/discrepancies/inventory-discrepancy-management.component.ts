import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import {
  InventoryDiscrepanciesService,
  type DiscrepancyListItemDto,
} from '../../../core/inventory/inventory-discrepancies.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-inventory-discrepancy-management',
  imports: [RouterLink, TranslatePipe, DatePipe],
  template: `
    <div class="disc-page">
      <h1>Transfer discrepancies</h1>
      @if (loading()) {
        <p>...</p>
      } @else {
        <table>
          <thead>
            <tr><th>Code</th><th>Transfer</th><th>Status</th><th>Detected</th></tr>
          </thead>
          <tbody>
            @for (d of rows(); track d.publicId) {
              <tr>
                <td>{{ d.code }}</td>
                <td>{{ d.transferCode }}</td>
                <td>{{ d.status }}</td>
                <td>{{ d.detectedAt | date: 'short' }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryDiscrepancyManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(InventoryDiscrepanciesService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly loading = signal(true);
  protected readonly rows = signal<DiscrepancyListItemDto[]>([]);

  constructor() {
    this.api
      .list()
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.rows.set(list));
  }
}
