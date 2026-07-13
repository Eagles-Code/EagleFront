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
import { DatePipe } from '@angular/common';
import { EMPTY, Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import { AuthService } from '../../core/auth/auth.service';
import {
  AUDIT_ACTION_TYPES,
  type AuditActionType,
  type AuditLogRowDto,
} from '../../core/audit-log/audit-log.model';
import { AuditLogService } from '../../core/audit-log/audit-log.service';
import { BranchLookupService } from '../../core/branches/branch-lookup.service';
import type { BranchLookupItem } from '../../core/models/branch-lookup.model';
import type { UserListItemDto } from '../../core/models/users.model';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { AppAuditPageComponent } from '../../shared/components';
import { UsersService } from '../../core/users/users.service';

@Component({
  selector: 'app-audit-log',
  imports: [AppAuditPageComponent, TranslatePipe, DatePipe],
  templateUrl: './audit-log.component.html',
  styleUrl: './audit-log.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditLogComponent {
  protected readonly actionTypes = AUDIT_ACTION_TYPES;

  private readonly auth = inject(AuthService);
  private readonly api = inject(AuditLogService);
  private readonly branchesApi = inject(BranchLookupService);
  private readonly usersApi = inject(UsersService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly listRequest = new Subject<void>();

  protected readonly lang = this.i18n.lang;
  protected readonly pageSize = 20;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<AuditLogRowDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly users = signal<UserListItemDto[]>([]);

  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly draftBranchPublicId = signal('');
  protected readonly draftUserPublicId = signal('');
  protected readonly draftActionType = signal<AuditActionType | ''>('');
  protected readonly draftEntityName = signal('');

  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly appliedBranchPublicId = signal('');
  protected readonly appliedUserPublicId = signal('');
  protected readonly appliedActionType = signal<AuditActionType | ''>('');
  protected readonly appliedEntityName = signal('');

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    if (n <= 0) {
      return [];
    }
    const current = this.pageSlice().idx + 1;
    const start = Math.max(1, current - 2);
    const end = Math.min(n, start + 4);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  constructor() {
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          this.error.set(null);
          const actionType = this.appliedActionType();
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              fromDate: this.appliedFromDate() || null,
              toDate: this.appliedToDate() || null,
              branchPublicId: this.appliedBranchPublicId() || null,
              userPublicId: this.appliedUserPublicId() || null,
              entityName: this.appliedEntityName() || null,
              actionType: actionType || null,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount);
          this.totalPages.set(pr.totalPages);
        },
        error: (err) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveApiError(err, this.i18n));
        },
      });

    afterNextRender(() => {
      this.loadLookups();
      this.refresh();
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('reports.view.view');
  }

  protected branchLabel(branch: BranchLookupItem): string {
    return this.lang() === 'en' ? branch.nameEn : branch.nameAr;
  }

  protected userLabel(user: UserListItemDto): string {
    const name = this.lang() === 'en' ? user.fullNameEn : user.fullNameAr;
    return name?.trim() || user.userName;
  }

  protected actionLabelKey(actionType: AuditActionType): string {
    return `auditLog.action${actionType}`;
  }

  protected actionChipClass(actionType: AuditActionType): string {
    switch (actionType) {
      case 'Create':
      case 'Approve':
      case 'Receive':
      case 'Resolve':
        return 'app-chip app-chip--success';
      case 'Delete':
      case 'Reject':
      case 'Cancel':
        return 'app-chip app-chip--error';
      case 'Update':
      case 'Submit':
      case 'Post':
        return 'app-chip app-chip--pending';
      case 'Login':
      case 'Logout':
        return 'app-chip app-chip--draft';
      default:
        return 'app-chip';
    }
  }

  protected userDisplay(row: AuditLogRowDto): string {
    return row.userDisplayName?.trim() || this.i18n.translate('auditLog.unknownUser');
  }

  protected branchDisplay(row: AuditLogRowDto): string {
    return row.branchNameEn?.trim() || this.i18n.translate('auditLog.unknownBranch');
  }

  protected applyFilters(): void {
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.appliedBranchPublicId.set(this.draftBranchPublicId());
    this.appliedUserPublicId.set(this.draftUserPublicId());
    this.appliedActionType.set(this.draftActionType());
    this.appliedEntityName.set(this.draftEntityName().trim());
    this.pageIndex.set(0);
    this.refresh();
  }

  protected resetFilters(): void {
    this.draftFromDate.set('');
    this.draftToDate.set('');
    this.draftBranchPublicId.set('');
    this.draftUserPublicId.set('');
    this.draftActionType.set('');
    this.draftEntityName.set('');
    this.appliedFromDate.set('');
    this.appliedToDate.set('');
    this.appliedBranchPublicId.set('');
    this.appliedUserPublicId.set('');
    this.appliedActionType.set('');
    this.appliedEntityName.set('');
    this.pageIndex.set(0);
    this.refresh();
  }

  protected refresh(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    const next = Math.max(0, Math.min(max, p));
    if (next === this.pageIndex() || this.loading()) {
      return;
    }
    this.pageIndex.set(next);
    this.refresh();
  }

  private loadLookups(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.branchesApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.branches.set(items ?? []),
        error: () => this.branches.set([]),
      });
    this.usersApi
      .listPaged({ pageNumber: 1, pageSize: 100, includeInactive: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pr) => this.users.set(pr.items ?? []),
        error: () => this.users.set([]),
      });
  }
}
