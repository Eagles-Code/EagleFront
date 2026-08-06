import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Subject } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import {
  ATTENDANCE_PERMISSIONS,
  authHasAttendancePermission,
} from '../../../core/hr/attendance-permissions';
import { AttendanceImportsService } from '../../../core/hr/attendance-imports.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  AttendanceImportBatchListItemDto,
  AttendanceImportDocumentStatus,
} from '../../../core/models/attendance-import.model';
import { IMPORT_SOURCE_ZKT, IMPORT_STATUS_DRAFT } from '../../../core/models/attendance-import.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import {
  defaultAttendanceDateRange,
  formatAttendanceDate,
  pickDefaultBranchPublicId,
} from '../attendance.util';
import {
  formatImportSummary,
  importSourceLabelKey,
  importStatusBadgeClass,
  importStatusLabelKey,
  resolveAttendanceImportError,
} from '../attendance-import.util';

type StatusTab = 'all' | 'draft' | 'posted' | 'cancelled';

@Component({
  selector: 'app-attendance-import-management',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './attendance-import-management.component.html',
  styleUrls: ['./attendance-import-management.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceImportManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(AttendanceImportsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly listRequest = new Subject<void>();
  private readonly defaultRange = defaultAttendanceDateRange();

  protected readonly pageSize = 10;
  protected readonly draftBranch = signal('');
  protected readonly draftFrom = signal(this.defaultRange.from);
  protected readonly draftTo = signal(this.defaultRange.to);
  protected readonly appliedBranch = signal('');
  protected readonly statusTab = signal<StatusTab>('draft');
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);  protected readonly rows = signal<AttendanceImportBatchListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) {
      return { from: 0, to: 0, idx };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    if (n <= 0) {
      return [];
    }
    const maxButtons = 7;
    if (n <= maxButtons) {
      return Array.from({ length: n }, (_, i) => i + 1);
    }
    const current = this.pageSlice().idx + 1;
    const start = Math.max(1, current - 2);
    const end = Math.min(n, start + maxButtons - 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('attendanceImport.noPermission'), 'attendance-import-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          const branch = this.appliedBranch().trim();
          if (!branch) {
            this.rows.set([]);
            this.totalCount.set(0);
            this.totalPages.set(0);
            return EMPTY;
          }
          this.loading.set(true);          const status = this.statusFilter();
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId: branch,
              status,
              fromDate: this.draftFrom(),
              toDate: this.draftTo(),
            })
            .pipe(
              catchError((err: unknown) => {
                this.error.set(resolveAttendanceImportError(err, this.i18n));
                return EMPTY;
              }),
              finalize(() => this.loading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        if (!page) {
          return;
        }
        this.rows.set(page.items);
        this.totalCount.set(page.totalCount);
        this.totalPages.set(page.totalPages);
      });

    afterNextRender(() => {
      this.branchLookup.getLookup().subscribe({
        next: (list) => {
          this.branches.set(list);
          const def = pickDefaultBranchPublicId(list);
          if (def && !this.draftBranch()) {
            this.draftBranch.set(def);
            this.appliedBranch.set(def);
            this.listRequest.next();
          }
        },
      });
    });
  }

  protected hasViewPermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.view);
  }

  protected hasImportPermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.import);
  }

  protected formatDate(iso: string): string {
    return formatAttendanceDate(iso, this.lang());
  }

  protected summary(row: AttendanceImportBatchListItemDto): string {
    return formatImportSummary(row.summaryJson, this.i18n);
  }

  protected statusKey(row: AttendanceImportBatchListItemDto): string {
    return importStatusLabelKey(row.status);
  }

  protected statusClass(row: AttendanceImportBatchListItemDto): string {
    return importStatusBadgeClass(row.status);
  }

  protected sourceKey(row: AttendanceImportBatchListItemDto): string {
    return importSourceLabelKey(row.source);
  }

  protected sourceIcon(row: AttendanceImportBatchListItemDto): string {
    return row.source === IMPORT_SOURCE_ZKT ? 'settings_remote' : 'table_chart';
  }

  protected applyFilters(): void {
    this.appliedBranch.set(normalizeGuidString(this.draftBranch()));
    this.pageIndex.set(0);
    this.listRequest.next();
  }

  protected onStatusTabChange(value: string): void {
    const tab = value as StatusTab;
    if (tab === this.statusTab()) {
      return;
    }
    this.statusTab.set(tab);
    this.pageIndex.set(0);
    this.listRequest.next();
  }

  protected openReview(publicId: string): void {
    void this.router.navigate(['/app/hr/attendance-imports', publicId]);
  }

  protected openImport(): void {
    void this.router.navigate(['/app/hr/attendance-imports/import']);
  }

  protected openDevices(): void {
    void this.router.navigate(['/app/hr/attendance-devices']);
  }

  protected refresh(): void {
    this.listRequest.next();
  }

  protected prevPage(): void {
    if (this.pageIndex() > 0) {
      this.pageIndex.update((i) => i - 1);
      this.listRequest.next();
    }
  }

  protected nextPage(): void {
    this.goPage(this.pageIndex() + 1);
  }

  protected goPage(index: number): void {
    if (index < 0 || index >= this.totalPages() || index === this.pageIndex()) {
      return;
    }
    this.pageIndex.set(index);
    this.listRequest.next();
  }

  private statusFilter(): AttendanceImportDocumentStatus | null {
    const tab = this.statusTab();
    if (tab === 'draft') {
      return IMPORT_STATUS_DRAFT;
    }
    if (tab === 'posted') {
      return 4;
    }
    if (tab === 'cancelled') {
      return 5;
    }
    return null;
  }
}
