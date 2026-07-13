import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CrmLeadsService } from '../../../../core/crm/crm-leads.service';
import { LeadSourceType, LeadStatus, type LeadListItemDto } from '../../../../core/crm/crm-lead.model';
import { CRM_LEAD_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import {
  SalesRepresentativesService,
  type SalesRepresentativeListItemDto,
} from '../../../../core/sales/sales-representatives.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  crmDisplayName,
  crmInitial,
  formatCrmDate,
  formatCrmMoney,
  leadCanConvert,
  leadSourceBadgeClass,
  leadSourceLabel,
  leadStatusBadgeClass,
  leadStatusDotClass,
  leadStatusLabel,
} from '../../crm.util';
import {
  AppListPageComponent,
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  AppTableToolbarStartDirective,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../../shared/components';
import { appTableLazyToPageQuery } from '../../../../shared/utils/app-table-lazy.util';

@Component({
  selector: 'app-lead-management',
  imports: [
    TranslatePipe,
    AppListPageComponent,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
    AppTableToolbarStartDirective,
  ],
  templateUrl: './lead-management.component.html',
  styleUrl: './lead-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeadManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly leadsApi = inject(CrmLeadsService);
  private readonly repsApi = inject(SalesRepresentativesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private lastLazy: AppTableLazyEvent = { first: 0, rows: 10, sortField: null, sortOrder: null, globalFilter: '', filters: {} };

  protected readonly statusFilter = signal<string>('all');
  protected readonly sourceFilter = signal<string>('all');
  protected readonly ownerFilter = signal<string>('all');

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<LeadListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly reps = signal<SalesRepresentativeListItemDto[]>([]);
  protected readonly openMenuId = signal<string | null>(null);

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly columns = computed<AppTableColumn[]>(() => [
    { field: 'code', header: this.i18n.translate('crm.leads.colName'), sortable: true, minWidth: '14rem' },
    { field: 'nameEn', header: this.i18n.translate('crm.leads.colCompany'), minWidth: '12rem' },
    { field: 'sourceType', header: this.i18n.translate('crm.leads.colSource'), minWidth: '9rem' },
    { field: 'status', header: this.i18n.translate('crm.leads.colStatus'), minWidth: '9rem' },
    { field: 'ownerSalesRepresentativePublicId', header: this.i18n.translate('crm.leads.colOwner'), minWidth: '11rem' },
    { field: 'nextFollowUpDate', header: this.i18n.translate('crm.leads.colLastContact'), sortable: true, minWidth: '10rem' },
  ]);

  constructor() {
    this.repsApi
      .list(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.reps.set(items), error: () => this.reps.set([]) });

    this.listRequest
      .pipe(
        switchMap((event) => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          this.error.set(null);
          this.lastLazy = event;
          const q = appTableLazyToPageQuery(event);
          const statusVal = this.statusFilter();
          const sourceVal = this.sourceFilter();
          const ownerVal = this.ownerFilter();
          return this.leadsApi
            .listPaged({
              pageNumber: q.pageNumber,
              pageSize: q.pageSize,
              search: q.search || null,
              status: statusVal === 'all' ? null : (Number(statusVal) as LeadListItemDto['status']),
              sourceType: sourceVal === 'all' ? null : (Number(sourceVal) as LeadListItemDto['sourceType']),
              ownerSalesRepresentativePublicId: ownerVal === 'all' ? null : ownerVal,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.rows.set(result.items ?? []);
          this.totalCount.set(result.totalCount ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.error.set(this.resolveListError(err));
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());

  }

  protected hasViewPermission(): boolean {
    return this.can(CRM_LEAD_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return this.can(CRM_LEAD_PERMISSIONS.edit);
  }

  protected hasCreatePermission(): boolean {
    return this.can(CRM_LEAD_PERMISSIONS.create);
  }

  protected hasApprovePermission(): boolean {
    return this.can(CRM_LEAD_PERMISSIONS.approve);
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
  }

  protected displayName(row: LeadListItemDto): string {
    return crmDisplayName(row, this.lang());
  }

  protected initial(row: LeadListItemDto): string {
    return crmInitial(this.displayName(row));
  }

  protected statusLabel(row: LeadListItemDto): string {
    return leadStatusLabel(row.status, this.i18n);
  }

  protected statusClass(row: LeadListItemDto): string {
    return leadStatusBadgeClass(row.status);
  }

  protected statusDotClass(row: LeadListItemDto): string {
    return leadStatusDotClass(row.status);
  }

  protected companyLabel(row: LeadListItemDto): string {
    const secondary = this.lang() === 'ar' ? row.nameEn?.trim() : row.nameAr?.trim();
    return secondary || '—';
  }

  protected toggleMenu(publicId: string): void {
    this.openMenuId.update((current) => (current === publicId ? null : publicId));
  }

  protected exportData(): void {
    const rows = this.rows();
    if (rows.length === 0) {
      return;
    }
    const header = ['Code', 'Name', 'Source', 'Status', 'Owner', 'Follow-up'];
    const lines = rows.map((row) =>
      [
        row.code,
        this.displayName(row),
        this.sourceLabel(row),
        this.statusLabel(row),
        this.ownerLabel(row.ownerSalesRepresentativePublicId),
        this.dateLabel(row.nextFollowUpDate ?? row.createdAt),
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const blob = new Blob([`\uFEFF${header.join(',')}\n${lines.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'crm-leads.csv';
    a.click();
    URL.revokeObjectURL(url);
    this.openMenuId.set(null);
  }

  protected sourceLabel(row: LeadListItemDto): string {
    return leadSourceLabel(row.sourceType, this.i18n);
  }

  protected sourceClass(row: LeadListItemDto): string {
    return leadSourceBadgeClass(row.sourceType);
  }

  protected ownerLabel(publicId: string | null): string {
    if (!publicId) {
      return '—';
    }
    const rep = this.reps().find((r) => r.publicId === publicId);
    if (!rep) {
      return '—';
    }
    return this.lang() === 'ar' ? rep.nameAr || rep.nameEn : rep.nameEn || rep.nameAr;
  }

  protected dateLabel(value: string | null): string {
    return formatCrmDate(value, this.lang());
  }

  protected money(value: number | null): string {
    return formatCrmMoney(value, this.lang());
  }

  protected canConvert(row: LeadListItemDto): boolean {
    return this.hasApprovePermission() && leadCanConvert(row);
  }

  protected openView(row: LeadListItemDto): void {
    this.openMenuId.set(null);
    if (!this.hasViewPermission()) {
      return;
    }
    void this.router.navigate(['/app/crm/leads', row.publicId]);
  }

  protected openEdit(row: LeadListItemDto): void {
    this.openMenuId.set(null);
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/crm/leads', row.publicId, 'edit']);
  }

  protected openConvert(row: LeadListItemDto): void {
    this.openMenuId.set(null);
    if (!this.canConvert(row)) {
      return;
    }
    void this.router.navigate(['/app/crm/leads', row.publicId, 'convert']);
  }

  protected addLead(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/crm/leads/new');
  }

  protected onFilterChange(): void {
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  protected refresh(): void {
    this.statusFilter.set('all');
    this.sourceFilter.set('all');
    this.ownerFilter.set('all');
    this.listRequest.next({ ...this.lastLazy, first: 0, globalFilter: '', filters: {} });
  }

  protected readonly LeadStatus = LeadStatus;
  protected readonly LeadSourceType = LeadSourceType;

  private ensureUserThenLoad(): void {
    const load = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };
    const u = this.auth.user();
    if (u?.permissions?.length) {
      load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: load,
      error: load,
    });
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next(this.lastLazy);
  }

  private resolveListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('crm.leads.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
