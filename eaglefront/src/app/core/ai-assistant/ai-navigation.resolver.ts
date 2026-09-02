import { Injectable, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';

export interface AiNavigationMatch {
  path: string;
  labelAr: string;
  labelEn: string;
}

interface AiNavEntry {
  path: string;
  labelAr: string;
  labelEn: string;
  permission?: string;
  module: string;
}

const NAV_ENTRIES: AiNavEntry[] = [
  { path: '/app/dashboard', labelAr: 'لوحة التحكم', labelEn: 'Dashboard', permission: 'core.dashboard.view', module: 'Core' },
  { path: '/app/sales/invoices', labelAr: 'فواتير المبيعات', labelEn: 'Sales Invoices', permission: 'sales.invoice.view', module: 'Sales' },
  { path: '/app/sales/quotations', labelAr: 'عروض الأسعار', labelEn: 'Sales Quotations', permission: 'sales.quotation.view', module: 'Sales' },
  { path: '/app/sales/returns', labelAr: 'مرتجعات المبيعات', labelEn: 'Sales Returns', permission: 'sales.return.view', module: 'Sales' },
  { path: '/app/purchases/invoices', labelAr: 'فواتير المشتريات', labelEn: 'Purchase Invoices', permission: 'purchases.invoice.view', module: 'Purchases' },
  { path: '/app/purchases/orders', labelAr: 'أوامر الشراء', labelEn: 'Purchase Orders', permission: 'purchases.order.view', module: 'Purchases' },
  { path: '/app/purchases/requests', labelAr: 'طلبات الشراء', labelEn: 'Purchase Requests', permission: 'purchases.request.view', module: 'Purchases' },
  { path: '/app/inventory/balances', labelAr: 'أرصدة المخزون', labelEn: 'Inventory Balances', permission: 'inventory.balance.view', module: 'Inventory' },
  { path: '/app/inventory/transfers', labelAr: 'تحويلات المخزون', labelEn: 'Inventory Transfers', permission: 'inventory.transfer.view', module: 'Inventory' },
  { path: '/app/inventory/transfer-lines', labelAr: 'تفاصيل التحويلات', labelEn: 'Transfer line details', permission: 'inventory.transfer.view', module: 'Inventory' },
  { path: '/app/inventory/pending-transfer-receipt', labelAr: 'تحويلات بانتظار الاستلام', labelEn: 'Pending transfer receipt', permission: 'inventory.in-transit.view', module: 'Inventory' },
  { path: '/app/inventory/count-sessions', labelAr: 'جلسات الجرد', labelEn: 'Inventory Count', permission: 'inventory.count.view', module: 'Inventory' },
  { path: '/app/treasury/transactions', labelAr: 'حركات الخزينة', labelEn: 'Treasury Transactions', permission: 'treasury.transaction.view', module: 'Treasury' },
  { path: '/app/treasury/expenses', labelAr: 'المصروفات', labelEn: 'Expenses', permission: 'treasury.expense.view', module: 'Treasury' },
  { path: '/app/accounting/journal-entries', labelAr: 'قيود اليومية', labelEn: 'Journal Entries', permission: 'accounting.journal.view', module: 'Accounting' },
  { path: '/app/accounting/chart-of-accounts', labelAr: 'دليل الحسابات', labelEn: 'Chart of Accounts', permission: 'accounting.account.view', module: 'Accounting' },
  { path: '/app/reports', labelAr: 'التقارير', labelEn: 'Reports Hub', permission: 'reports.view.view', module: 'Reports' },
  { path: '/app/hr/employees', labelAr: 'الموظفون', labelEn: 'Employees', permission: 'hr.employee.view', module: 'HR' },
  { path: '/app/hr/payroll', labelAr: 'الرواتب', labelEn: 'Payroll', permission: 'hr.payroll.view', module: 'HR' },
  { path: '/app/hr/leave-requests', labelAr: 'طلبات الإجازة', labelEn: 'Leave Requests', permission: 'hr.leave-request.view', module: 'HR' },
  { path: '/app/maintenance/work-orders', labelAr: 'أوامر الصيانة', labelEn: 'Maintenance Work Orders', permission: 'maintenance.work-order.view', module: 'Maintenance' },
  { path: '/app/manufacturing/production-orders', labelAr: 'أوامر الإنتاج', labelEn: 'Production Orders', permission: 'manufacturing.production-order.view', module: 'Manufacturing' },
  { path: '/app/manufacturing/boms', labelAr: 'قوائم المواد', labelEn: 'BOMs', permission: 'manufacturing.bom.view', module: 'Manufacturing' },
  { path: '/app/crm/leads', labelAr: 'عملاء محتملون', labelEn: 'CRM Leads', permission: 'crm.lead.view', module: 'CRM' },
  { path: '/app/crm/opportunities', labelAr: 'الفرص', labelEn: 'CRM Opportunities', permission: 'crm.opportunity.view', module: 'CRM' },
  { path: '/app/pos/shift', labelAr: 'وردية نقطة البيع', labelEn: 'POS Shift', permission: 'pos.shift.view', module: 'POS' },
  { path: '/app/projects', labelAr: 'المشاريع', labelEn: 'Projects', permission: 'projects.project.view', module: 'Projects' },
  { path: '/app/fixed-assets/assets', labelAr: 'الأصول الثابتة', labelEn: 'Fixed Assets', permission: 'fixed-assets.asset.view', module: 'Fixed Assets' },
  { path: '/app/partners', labelAr: 'الشركاء', labelEn: 'Partners', permission: 'core.partner.view', module: 'Core' },
  { path: '/app/products', labelAr: 'المنتجات', labelEn: 'Products', permission: 'catalog.product.view', module: 'Catalog' },
  { path: '/app/messages', labelAr: 'الرسائل', labelEn: 'Messages', permission: 'platform.chat.view', module: 'Platform' },
  { path: '/app/assistant', labelAr: 'المساعد الذكي', labelEn: 'AI Assistant', permission: 'platform.ai-assistant.use', module: 'Platform' },
];

const NAV_PATTERNS: RegExp[] = [
  /^(?:وديني|ودّيني|خذني|روح|افتح|انقلني|ودني|و\s*ديني)\s*(?:على|الى|إلى|ل)?\s*(.+)$/iu,
  /^(?:go to|open|take me to|navigate to)\s+(.+)$/iu,
];

@Injectable({ providedIn: 'root' })
export class AiNavigationResolverService {
  private readonly auth = inject(AuthService);

  tryResolveFromMessage(message: string): AiNavigationMatch | null {
    const target = this.extractTarget(message);
    if (!target) {
      return null;
    }
    return this.resolveFeature(target);
  }

  resolveFeature(feature: string): AiNavigationMatch | null {
    const term = feature.trim();
    if (!term) {
      return null;
    }

    const accessible = NAV_ENTRIES.filter(
      (e) => !e.permission || this.auth.hasPermission(e.permission),
    );

    const direct =
      accessible.find(
        (e) =>
          includes(e.labelAr, term) ||
          includes(e.labelEn, term) ||
          includes(e.module, term) ||
          includes(e.path, term.replace(/\s+/g, '-')),
      ) ??
      accessible.find((e) =>
        term
          .split(/\s+/)
          .filter((w) => w.length > 2)
          .some(
            (word) =>
              includes(e.labelAr, word) || includes(e.labelEn, word) || includes(e.module, word),
          ),
      );

    return direct
      ? { path: direct.path, labelAr: direct.labelAr, labelEn: direct.labelEn }
      : null;
  }

  private extractTarget(message: string): string | null {
    const text = message.trim();
    for (const pattern of NAV_PATTERNS) {
      const match = pattern.exec(text);
      if (match?.[1]) {
        return match[1].trim();
      }
    }
    return null;
  }
}

function includes(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}
