import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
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
import { FormsModule } from '@angular/forms';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';
import { dateRangeToUtc } from '../../../../core/ui/management-summary.util';

@Component({
  selector: 'app-lead-management',
  imports: [TranslatePipe, FormsModule, AppDateInputComponent,
    AppPaginationNavComponent,
  ],
  templateUrl: './lead-management.component.html',
  styleUrl: './lead-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeadManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly leadsApi = inject(CrmLeadsService);
  private readonly repsApi = inject(SalesRepresentativesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<string>('all');
  protected readonly sourceFilter = signal<string>('all');
  protected readonly ownerFilter = signal<string>('all');
  protected readonly draftFollowUpFrom = signal('');
  protected readonly draftFollowUpTo = signal('');
  protected readonly appliedFollowUpFrom = signal('');
  protected readonly appliedFollowUpTo = signal('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly rows = signal<LeadListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly reps = signal<SalesRepresentativeListItemDto[]>([]);
  protected readonly openMenuId = signal<string | null>(null);

  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) {
      return { from: 0, to: 0, idx, slice: this.rows() };
    }
    return {
      from: idx * ps + 1,
      to: Math.min(total, (idx + 1) * ps),
      idx,
      slice: this.rows(),
    };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('crm.leads.noPermission'), 'lead-management-perm-0');
      }
    });

    this.repsApi
      .list(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.reps.set(items), error: () => this.reps.set([]) });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const statusVal = this.statusFilter();
          const sourceVal = this.sourceFilter();
          const ownerVal = this.ownerFilter();
          const { fromUtc: followUpFromUtc, toUtc: followUpToUtc } = dateRangeToUtc(
            this.appliedFollowUpFrom(),
            this.appliedFollowUpTo(),
          );
          return this.leadsApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              status: statusVal === 'all' ? null : (Number(statusVal) as LeadListItemDto['status']),
              sourceType: sourceVal === 'all' ? null : (Number(sourceVal) as LeadListItemDto['sourceType']),
              ownerSalesRepresentativePublicId: ownerVal === 'all' ? null : ownerVal,
              followUpFromUtc,
              followUpToUtc,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.rows.set(result.items ?? []);
          this.totalCount.set(result.totalCount ?? 0);
          this.totalPages.set(result.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(this.resolveListError(err));
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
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
    const rows = this.pageSlice().slice;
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

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.searchQuery.set(this.searchInput());
      this.pageIndex.set(0);
      this.requestListLoad();
    }, 350);
  }

  protected onFilterChange(): void {
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected applyDateFilters(): void {
    this.appliedFollowUpFrom.set(this.draftFollowUpFrom());
    this.appliedFollowUpTo.set(this.draftFollowUpTo());
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.statusFilter.set('all');
    this.sourceFilter.set('all');
    this.ownerFilter.set('all');
    this.draftFollowUpFrom.set('');
    this.draftFollowUpTo.set('');
    this.appliedFollowUpFrom.set('');
    this.appliedFollowUpTo.set('');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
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
    this.listRequest.next();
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
