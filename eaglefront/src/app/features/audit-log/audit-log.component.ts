import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../core/ui/toast-feedback.util';
import { ToastService } from '../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { buildAuditLogFallbackMessage } from '../../core/audit-log/audit-log-message.util';
import {
  auditLogModuleLabelKey,
  buildAuditLogExportFileName,
  downloadAuditLogBlob,
  formatAuditLogDate,
  formatAuditLogTime,
} from '../../core/audit-log/audit-log-display.util';
import { BranchLookupService } from '../../core/branches/branch-lookup.service';
import type { BranchLookupItem } from '../../core/models/branch-lookup.model';
import type { UserListItemDto } from '../../core/models/users.model';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { UsersService } from '../../core/users/users.service';
import { SequencesService } from '../../core/sequences/sequences.service';
import type { SequenceEntityLookupItem } from '../../core/models/sequence.model';
import { AppDateInputComponent } from '../../core/forms/inputs/app-date-input.component';
import { normalizeFilterDateRange } from '../../core/ui/management-summary.util';

@Component({
  selector: 'app-audit-log',
  imports: [
    FormsModule,
    TranslatePipe,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './audit-log.component.html',
  styleUrl: './audit-log.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditLogComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly actionTypes = AUDIT_ACTION_TYPES;

  private readonly auth = inject(AuthService);
  private readonly api = inject(AuditLogService);
  private readonly branchesApi = inject(BranchLookupService);
  private readonly usersApi = inject(UsersService);
  private readonly sequencesApi = inject(SequencesService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly listRequest = new Subject<void>();

  protected readonly lang = this.i18n.lang;
  protected readonly pageSize = 20;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly exporting = signal(false);
  protected readonly rows = signal<AuditLogRowDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly users = signal<UserListItemDto[]>([]);
  protected readonly entities = signal<SequenceEntityLookupItem[]>([]);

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

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('auditLog.noPermission'), 'audit-log-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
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

  protected entityLabel(entity: SequenceEntityLookupItem): string {
    return this.lang() === 'en' ? entity.nameEn : entity.nameAr;
  }

  protected actionLabelKey(actionType: AuditActionType): string {
    return `auditLog.action${actionType}`;
  }

  protected actionChipClass(actionType: AuditActionType): string {
    switch (actionType) {
      case 'Submit':
        return 'al-event al-event--submit';
      case 'Approve':
        return 'al-event al-event--approve';
      case 'Reject':
        return 'al-event al-event--reject';
      case 'Post':
        return 'al-event al-event--post';
      case 'Cancel':
        return 'al-event al-event--cancel';
      case 'Receive':
        return 'al-event al-event--receive';
      case 'Resolve':
        return 'al-event al-event--resolve';
      case 'Create':
        return 'al-event al-event--create';
      case 'Delete':
        return 'al-event al-event--delete';
      case 'Update':
        return 'al-event al-event--update';
      case 'Login':
      case 'Logout':
        return 'al-event al-event--auth';
      default:
        return 'al-event';
    }
  }

  protected formatDate(value: string): string {
    return formatAuditLogDate(value, this.lang());
  }

  protected formatTime(value: string): string {
    return formatAuditLogTime(value, this.lang());
  }

  protected moduleLabel(row: AuditLogRowDto): string {
    return this.i18n.translate(auditLogModuleLabelKey(row.moduleKey));
  }

  protected rowMessage(row: AuditLogRowDto): string {
    const lang = this.lang();
    const primary = lang === 'ar' ? row.messageAr : row.messageEn;
    if (primary?.trim()) {
      return primary.trim();
    }
    const secondary = lang === 'ar' ? row.messageEn : row.messageAr;
    if (secondary?.trim()) {
      return secondary.trim();
    }
    return buildAuditLogFallbackMessage(row, lang);
  }

  protected userDisplay(row: AuditLogRowDto): string {
    return row.userDisplayName?.trim() || this.i18n.translate('auditLog.unknownUser');
  }

  protected branchDisplay(row: AuditLogRowDto): string {
    const name = this.lang() === 'ar' ? row.branchNameAr : row.branchNameEn;
    const fallback = this.lang() === 'ar' ? row.branchNameEn : row.branchNameAr;
    return name?.trim() || fallback?.trim() || this.i18n.translate('auditLog.unknownBranch');
  }

  protected exportExcel(): void {
    if (!this.hasViewPermission() || this.exporting()) {
      return;
    }

    this.exporting.set(true);
    const actionType = this.appliedActionType();
    this.api
      .exportExcel({
        locale: this.lang(),
        fromDate: this.appliedFromDate() || null,
        toDate: this.appliedToDate() || null,
        branchPublicId: this.appliedBranchPublicId() || null,
        userPublicId: this.appliedUserPublicId() || null,
        entityName: this.appliedEntityName() || null,
        actionType: actionType || null,
      })
      .pipe(
        finalize(() => this.exporting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (blob) => downloadAuditLogBlob(blob, buildAuditLogExportFileName()),
        error: (err) => this.error.set(resolveApiError(err, this.i18n)),
      });
  }

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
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
    this.sequencesApi
      .getEntities()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.entities.set(items ?? []),
        error: () => this.entities.set([]),
      });
  }
}
