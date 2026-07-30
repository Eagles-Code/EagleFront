import { ChangeDetectionStrategy, Component, inject, effect } from '@angular/core';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { authHasOperationalReportPermission } from '../../../core/reports/reports-permissions';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  OPERATIONAL_REPORTS,
  REPORT_CATEGORIES,
  reportAppPath,
  reportDescKey,
  reportsAppPath,
  type ReportCategory,
  type ReportDefinition,
} from '../report-registry';

@Component({
  selector: 'app-reports-hub',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './reports-hub.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', '../reports-shared.scss', './reports-hub.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportsHubComponent {
  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('reports.noPermission'), 'reports-hub-perm-0');
      }
    });
  }

  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);

  protected readonly hubPath = reportsAppPath();
  protected readonly categories = REPORT_CATEGORIES;

  protected reportsInCategory(category: ReportCategory): ReportDefinition[] {
    return OPERATIONAL_REPORTS.filter((r) => r.category === category && this.canViewReport(r));
  }

  protected reportLink(def: ReportDefinition): string {
    if (def.externalPath) {
      return def.externalPath;
    }
    return reportAppPath(def.category, def.key);
  }

  protected descKey(def: ReportDefinition): string {
    return reportDescKey(def);
  }

  protected canViewReport(def: ReportDefinition): boolean {
    return authHasOperationalReportPermission(this.auth, def.permission ?? 'reports.view');
  }

  protected totalReports(): number {
    return OPERATIONAL_REPORTS.filter((r) => this.canViewReport(r)).length;
  }

  protected hasViewPermission(): boolean {
    return this.categories.some((c) => this.reportsInCategory(c.id).length > 0);
  }

  protected lang(): string {
    return this.i18n.lang();
  }
}
