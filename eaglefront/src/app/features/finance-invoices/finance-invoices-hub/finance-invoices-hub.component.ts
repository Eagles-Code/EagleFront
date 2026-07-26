import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  INVOICE_PAYMENT_PERMISSIONS,
  authHasInvoicePaymentPermission,
} from '../../../core/treasury/invoice-payments-permissions';
import { authHasOperationalReportPermission } from '../../../core/reports/reports-permissions';
import { reportAppPath } from '../../reports/report-registry';

@Component({
  selector: 'app-finance-invoices-hub',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './finance-invoices-hub.component.html',
  styleUrl: './finance-invoices-hub.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinanceInvoicesHubComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);

  protected readonly salesSummaryPath = reportAppPath('sales', 'summary');
  protected readonly purchaseSummaryPath = reportAppPath('purchases', 'summary');
  protected readonly dueInvoicesPath = reportAppPath('financial', 'due-invoices');
  protected readonly invoicePaymentsPath = '/app/treasury/invoice-payments';

  protected canViewSalesSummary(): boolean {
    return authHasOperationalReportPermission(this.auth, 'reports.view');
  }

  protected canViewPurchaseSummary(): boolean {
    return authHasOperationalReportPermission(this.auth, 'reports.view');
  }

  protected canViewDueInvoices(): boolean {
    return authHasOperationalReportPermission(this.auth, 'reports.view');
  }

  protected canViewInvoicePayments(): boolean {
    return authHasInvoicePaymentPermission(this.auth, INVOICE_PAYMENT_PERMISSIONS.view);
  }

  protected hasAnySection(): boolean {
    return (
      this.canViewSalesSummary() ||
      this.canViewPurchaseSummary() ||
      this.canViewDueInvoices() ||
      this.canViewInvoicePayments()
    );
  }
}
