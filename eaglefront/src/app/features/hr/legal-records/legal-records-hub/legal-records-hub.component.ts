import { ToastService } from '../../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrLegalRecordsService } from '../../../../core/hr/hr-legal-records.service';
import {
  LEGAL_RECORDS_PERMISSIONS,
  authHasLegalRecordsPermission,
} from '../../../../core/hr/legal-records-permissions';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  LegalRecordCategory,
  LegalRecordListItemDto,
  LegalRecordStatus,
} from '../../../../core/models/legal-record.model';
import { HrPageHeaderComponent } from '../../design/hr-page-header/hr-page-header.component';
import {
  formatLegalDate,
  legalRecordCategoryLabelKey,
  legalRecordStatusBadgeClass,
  legalRecordStatusLabelKey,
  resolveLegalRecordError,
} from '../legal-record.util';

type LegalTab = 'all' | 'violations' | 'warnings' | 'penalties' | 'eos';

@Component({
  selector: 'app-legal-records-hub',
  imports: [RouterLink, TranslatePipe, HrPageHeaderComponent],
  templateUrl: './legal-records-hub.component.html',
  styleUrl: './legal-records-hub.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hr-theme--enterprise' },
})
export class LegalRecordsHubComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(HrLegalRecordsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly activeTab = signal<LegalTab>('all');
  protected readonly search = signal('');
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = 10;

  protected readonly totalViolations = signal(0);
  protected readonly ongoingInvestigations = signal(0);
  protected readonly activeWarnings = signal(0);
  protected readonly rows = signal<LegalRecordListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly activities = signal<{ recordNo: string; summary: string; updatedAt: string }[]>([]);

  protected readonly formatDate = formatLegalDate;
  protected readonly statusLabelKey = legalRecordStatusLabelKey;
  protected readonly statusBadgeClass = legalRecordStatusBadgeClass;
  protected readonly categoryLabelKey = legalRecordCategoryLabelKey;

  protected readonly hasCreate = computed(() =>
    authHasLegalRecordsPermission(this.auth, LEGAL_RECORDS_PERMISSIONS.create),
  );

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalCount() / this.pageSize)),
  );

  constructor() {
    this.loadDashboard();
    this.loadList();
  }

  protected employeeName(row: LegalRecordListItemDto): string {
    return this.i18n.lang() === 'en' ? row.employeeNameEn || row.employeeNameAr : row.employeeNameAr || row.employeeNameEn;
  }

  protected employeeMeta(row: LegalRecordListItemDto): string {
    const dept = this.i18n.lang() === 'en' ? row.departmentEn : row.departmentAr;
    const job = this.i18n.lang() === 'en' ? row.jobTitleEn : row.jobTitleAr;
    return [job, dept].filter(Boolean).join(' · ');
  }

  protected initials(row: LegalRecordListItemDto): string {
    const name = this.employeeName(row);
    const parts = name.split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
  }

  protected setTab(tab: LegalTab): void {
    this.activeTab.set(tab);
    this.pageIndex.set(0);
    this.loadList();
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.pageIndex.set(0);
    this.loadList();
  }

  protected prevPage(): void {
    if (this.pageIndex() <= 0) return;
    this.pageIndex.update((p) => p - 1);
    this.loadList();
  }

  protected nextPage(): void {
    if (this.pageIndex() + 1 >= this.totalPages()) return;
    this.pageIndex.update((p) => p + 1);
    this.loadList();
  }

  protected manage(row: LegalRecordListItemDto): void {
    const base = '/app/hr/legal';
    if (row.category === LegalRecordCategory.Violation) {
      void this.router.navigateByUrl(`${base}/violations/${row.publicId}/edit`);
    } else if (row.category === LegalRecordCategory.Warning) {
      void this.router.navigateByUrl(`${base}/warnings/${row.publicId}/edit`);
    } else if (row.category === LegalRecordCategory.Penalty) {
      void this.router.navigateByUrl(`${base}/penalties/${row.publicId}/edit`);
    } else {
      void this.router.navigateByUrl(`${base}/end-of-service/${row.publicId}`);
    }
  }

  private categoryFilter(): LegalRecordCategory | undefined {
    switch (this.activeTab()) {
      case 'violations':
        return LegalRecordCategory.Violation;
      case 'warnings':
        return LegalRecordCategory.Warning;
      case 'penalties':
        return LegalRecordCategory.Penalty;
      case 'eos':
        return LegalRecordCategory.EndOfService;
      default:
        return undefined;
    }
  }

  private loadDashboard(): void {
    this.api
      .dashboard()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError((err) => {
          this.error.set(resolveLegalRecordError(err, this.i18n.lang()));
          return of(null);
        }),
      )
      .subscribe((data) => {
        if (!data) return;
        this.totalViolations.set(data.totalViolations);
        this.ongoingInvestigations.set(data.ongoingInvestigations);
        this.activeWarnings.set(data.activeWarnings);
        this.activities.set(
          data.recentActivities.map((a) => ({
            recordNo: a.recordNo,
            summary: a.summary,
            updatedAt: a.updatedAt,
          })),
        );
      });
  }

  private loadList(): void {
    this.loading.set(true);
    this.api
      .list(this.pageIndex() + 1, this.pageSize, this.categoryFilter(), undefined, this.search())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
        catchError((err) => {
          this.error.set(resolveLegalRecordError(err, this.i18n.lang()));
          return of({ items: [], totalCount: 0, pageNumber: 1, pageSize: 10, totalPages: 1 });
        }),
      )
      .subscribe((page) => {
        this.rows.set(page.items ?? []);
        this.totalCount.set(page.totalCount ?? 0);
      });
  }
}
