import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { ToastService } from '../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HrOrgChartService, type OrgChartNode } from '../../../core/hr/hr-org-chart.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { employeeInitials } from '../employee.util';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';

@Component({
  selector: 'app-hr-org-chart',
  imports: [TranslatePipe],
  templateUrl: './hr-org-chart.component.html',
  styleUrls: ['./hr-org-chart.component.scss'],
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrOrgChartComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(HrOrgChartService);
  private readonly tokenStore = inject(TokenStore);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly nodes = signal<OrgChartNode[]>([]);
  constructor() {
    const branch = this.tokenStore.getBranchPublicId() ?? '';
    if (!branch) {
      this.error.set(this.i18n.translate('orgChart.branchRequired'));
      return;
    }
    this.api.getTree(branch).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (n) => this.nodes.set(n),
      error: () => this.error.set(this.i18n.translate('orgChart.errorLoad')),
    });
  }

  protected displayName(n: OrgChartNode): string {
    return this.i18n.lang() === 'ar' ? n.nameAr : n.nameEn;
  }

  protected managerName(n: OrgChartNode): string | null {
    if (!n.managerEmployeePublicId) return null;
    return this.i18n.lang() === 'ar' ? n.managerNameAr : n.managerNameEn;
  }

  protected initials(n: OrgChartNode): string {
    return employeeInitials(this.displayName(n));
  }
}
