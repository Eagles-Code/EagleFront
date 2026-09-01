import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, forkJoin, of } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import {
  PAYROLL_LIST_BRANCH_STORAGE_KEY,
  readStoredHrBranch,
  resolveDefaultHrBranchPublicId,
  writeStoredHrBranch,
} from '../../../core/hr/hr-branch-context';
import { PayrollDomainService } from '../../../core/hr/payroll-domain.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import type { PayrollCrudRow, WorkEntryDto, WorkEntrySource, WorkEntryState } from '../../../core/models/payroll-domain.model';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { hrPayrollAppPath } from '../payroll.routes';
import {
  formatPayrollDate,
  resolvePayrollError,
  translateWorkEntryTypeCode,
} from '../payroll.util';

@Component({
  selector: 'app-work-entries',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, AppDateInputComponent,
    AppPaginationNavComponent,
  ],
  templateUrl: './work-entries.component.html',
  styleUrls: ['../payroll-shared.scss', './work-entries.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkEntriesComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly api = inject(PayrollDomainService);
  private readonly auth = inject(AuthService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly i18n = inject(I18nService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly tokenStore = inject(TokenStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly refresh = new Subject<void>();

  protected readonly hrPayrollAppPath = hrPayrollAppPath;
  protected readonly loading = signal(false);
  protected readonly rows = signal<WorkEntryDto[]>([]);
  protected readonly workEntryTypes = signal<PayrollCrudRow[]>([]);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly branchFilter = signal('');
  protected readonly payrollRunFilter = signal('');
  protected readonly needsBranchSelection = signal(false);
  protected readonly employeeSearch = signal('');
  protected readonly employeePickerOpen = signal(false);
  protected readonly totalPages = signal(0);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = 15;
  protected readonly conflictRows = computed(() => this.rows().filter((row) => row.state === 'conflict'));

  protected readonly filteredEmployees = computed(() => {
    this.i18n.lang();
    const q = this.employeeSearch().trim().toLowerCase();
    const list = this.employees();
    const matches = q
      ? list.filter((employee) => {
          const label = this.employeeLabel(employee).toLowerCase();
          return label.includes(q) || employee.employeeCode.toLowerCase().includes(q);
        })
      : list;
    return matches.slice(0, 20);
  });

  protected hasActiveFilters(): boolean {
    const raw = this.filters.getRawValue();
    return Boolean(
      raw.employeePublicId.trim()
        || raw.workEntryTypePublicId.trim()
        || raw.state
        || raw.source
        || raw.periodStart.trim()
        || raw.periodEnd.trim(),
    );
  }

  protected emptyMessageKey(): string {
    if (this.needsBranchSelection()) {
      return 'payrollSetup.workEntries.emptyNoBranch';
    }
    if (this.hasActiveFilters()) {
      return 'payrollSetup.workEntries.emptyForFilters';
    }
    if (this.payrollRunFilter().trim()) {
      return 'payrollSetup.workEntries.emptyForRun';
    }
    return 'payrollSetup.workEntries.emptyNotGenerated';
  }

  protected readonly filters = this.fb.nonNullable.group({
    employeePublicId: [''],
    periodStart: [''],
    periodEnd: [''],
    workEntryTypePublicId: [''],
    state: ['' as '' | WorkEntryState],
    source: ['' as '' | WorkEntrySource],
  });

  protected readonly formatDate = (value: string) => formatPayrollDate(value, this.i18n.lang());

  protected lang(): string {
    return this.i18n.lang();
  }

  protected stateLabel(state: WorkEntryState): string {
    const map: Record<WorkEntryState, string> = {
      draft: 'payrollSetup.workEntries.stateDraft',
      validated: 'payrollSetup.workEntries.stateValidated',
      conflict: 'payrollSetup.workEntries.stateConflict',
    };
    return this.i18n.translate(map[state] ?? state);
  }

  protected sourceLabel(source: WorkEntrySource): string {
    const map: Record<WorkEntrySource, string> = {
      attendance: 'payrollSetup.workEntries.sourceAttendance',
      leave: 'payrollSetup.workEntries.sourceLeave',
      manual: 'payrollSetup.workEntries.sourceManual',
      contract: 'payrollSetup.workEntries.sourceContract',
    };
    return this.i18n.translate(map[source] ?? source);
  }

  constructor() {
    effect(() => {
      if (this.needsBranchSelection()) {
        toastPermissionWarning(this.toast, this.i18n.translate('payrollSetup.workEntries.emptyNoBranch'), 'work-entries-perm-0');
      }
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const run = params.get('run')?.trim() ?? '';
      const from = params.get('from')?.trim() ?? '';
      const to = params.get('to')?.trim() ?? '';
      const branch = params.get('branch')?.trim() ?? '';

      this.payrollRunFilter.set(run);
      if (branch) {
        this.branchFilter.set(branch);
        writeStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY, branch);
      }
      if (from || to) {
        this.filters.patchValue({
          periodStart: from,
          periodEnd: to,
        }, { emitEvent: false });
      }
    });

    this.refresh
      .pipe(
        switchMap(() => {
          const branchId = this.effectiveBranchId();
          if (!branchId) {
            this.needsBranchSelection.set(true);
            this.rows.set([]);
            this.totalPages.set(0);
            return EMPTY;
          }
          this.needsBranchSelection.set(false);
          this.loading.set(true);
          const raw = this.filters.getRawValue();
          const runId = this.payrollRunFilter().trim() || null;
          return forkJoin({
            entries: this.api.listWorkEntries({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId: branchId,
              payrollRunPublicId: runId,
              employeePublicId: raw.employeePublicId || null,
              periodStart: raw.periodStart || null,
              periodEnd: raw.periodEnd || null,
              workEntryTypePublicId: raw.workEntryTypePublicId || null,
              state: raw.state || null,
              source: raw.source || null,
            }),
            types: this.api.listCrud('hr/work-entry-types', { pageNumber: 1, pageSize: 100 }),
          }).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ entries, types }) => {
          this.rows.set(entries.items);
          this.totalPages.set(entries.totalPages);
          this.workEntryTypes.set(types.items);
        },
        error: (err: unknown) => this.handleError(err),
      });

    afterNextRender(() => {
      this.auth
        .loadCurrentUser()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => this.loadBranchesAndList(),
          error: () => this.loadBranchesAndList(),
        });
    });
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.employeePickerOpen.set(false);
    }
  }

  protected branchLabel(id: string): string {
    const branch = this.branches().find((item) => item.publicId === id);
    return branch ? branchLookupLabel(branch, this.lang()) : id;
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    writeStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY, value || null);
    if (value.trim()) {
      this.tokenStore.setBranchPublicId(value.trim());
    }
    this.pageIndex.set(0);
    this.loadEmployees();
    this.reload();
  }

  protected clearRunFilter(): void {
    this.payrollRunFilter.set('');
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { run: null, from: null, to: null },
      queryParamsHandling: 'merge',
    });
    this.pageIndex.set(0);
    this.reload();
  }

  protected applyFilters(): void {
    const raw = this.filters.getRawValue();
    if (raw.periodStart && raw.periodEnd && raw.periodStart > raw.periodEnd) {
      this.error.set(this.i18n.translate('payrollSetup.workEntries.periodOrderError'));
      return;
    }
    this.pageIndex.set(0);
    this.reload();
  }

  protected clearFilters(): void {
    this.filters.reset({
      employeePublicId: '',
      periodStart: '',
      periodEnd: '',
      workEntryTypePublicId: '',
      state: '',
      source: '',
    });
    this.employeeSearch.set('');
    this.employeePickerOpen.set(false);
    this.applyFilters();
  }

  protected goToPage(page: number): void {
    this.pageIndex.set(page);
    this.reload();
  }

  protected rowId(row: PayrollCrudRow): string {
    const id = row['publicId'];
    return typeof id === 'string' ? id : '';
  }

  protected rowName(row: PayrollCrudRow): string {
    return this.workEntryTypeLabel(row);
  }

  protected workEntryTypeLabel(row: PayrollCrudRow): string {
    const code = typeof row['code'] === 'string' ? row['code'].trim() : '';
    const name = typeof row['name'] === 'string' ? row['name'].trim() : '';
    const translated = code ? translateWorkEntryTypeCode(this.i18n, code) : '';
    const label = translated || name || this.rowId(row);
    return code ? `${code} — ${label}` : label;
  }

  protected workEntryTypeDisplay(row: WorkEntryDto): string {
    const type = this.workEntryTypes().find((item) => this.rowId(item) === row.workEntryTypePublicId);
    if (type) {
      return this.workEntryTypeLabel(type);
    }
    const translated = row.workEntryTypeName ? translateWorkEntryTypeCode(this.i18n, row.workEntryTypeName) : '';
    return translated || row.workEntryTypeName || row.workEntryTypePublicId;
  }

  protected employeeLabel(employee: EmployeeLookupItemDto): string {
    return this.lang() === 'en'
      ? employee.displayNameEn || employee.displayNameAr || employee.employeeCode
      : employee.displayNameAr || employee.displayNameEn || employee.employeeCode;
  }

  protected employeeRowName(row: WorkEntryDto): string {
    const match = this.employees().find((employee) => employee.publicId === row.employeePublicId);
    if (match) {
      return this.employeeLabel(match);
    }
    return row.employeeName || row.employeeCode;
  }

  protected onEmployeeSearchInput(value: string): void {
    this.employeeSearch.set(value);
    this.employeePickerOpen.set(true);
    if (!value.trim()) {
      this.filters.controls.employeePublicId.setValue('');
    }
  }

  protected openEmployeePicker(): void {
    this.employeePickerOpen.set(true);
  }

  protected selectEmployee(employee: EmployeeLookupItemDto): void {
    this.filters.controls.employeePublicId.setValue(employee.publicId);
    this.employeeSearch.set(`${this.employeeLabel(employee)} (${employee.employeeCode})`);
    this.employeePickerOpen.set(false);
  }

  protected clearEmployeeSelection(): void {
    this.filters.controls.employeePublicId.setValue('');
    this.employeeSearch.set('');
    this.employeePickerOpen.set(false);
  }

  protected stateClass(state: WorkEntryState): string {
    return `work-entries-page__state work-entries-page__state--${state}`;
  }

  protected periodLabel(row: WorkEntryDto): string {
    const empty = this.i18n.translate('payrollSetup.common.emptyValue');
    if (row.dateFrom || row.dateTo) {
      return `${row.dateFrom ? this.formatDate(row.dateFrom) : empty} - ${row.dateTo ? this.formatDate(row.dateTo) : empty}`;
    }
    return this.formatDate(row.date);
  }

  private loadBranchesAndList(): void {
    this.branchLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.branches.set(list);
          if (!this.branchFilter().trim()) {
            const resolved = resolveDefaultHrBranchPublicId(
              readStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY),
              this.tokenStore.getBranchPublicId(),
              list,
            );
            if (resolved) {
              this.branchFilter.set(resolved);
              writeStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY, resolved);
            }
          }
          this.loadEmployees();
          this.syncEmployeeSearchFromFilter();
          this.reload();
        },
        error: () => {
          this.branches.set([]);
          this.loadEmployees();
          this.reload();
        },
      });
  }

  private effectiveBranchId(): string {
    const selected = this.branchFilter().trim();
    if (selected) {
      return selected;
    }
    return this.tokenStore.getBranchPublicId() ?? '';
  }

  private loadEmployees(): void {
    const branchId = this.effectiveBranchId();
    if (!branchId.trim()) {
      this.employees.set([]);
      return;
    }
    this.employeesApi
      .lookup(branchId)
      .pipe(catchError(() => of([] as EmployeeLookupItemDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => {
        this.employees.set(items);
        this.syncEmployeeSearchFromFilter();
      });
  }

  private syncEmployeeSearchFromFilter(): void {
    const employeeId = this.filters.controls.employeePublicId.value.trim();
    if (!employeeId) {
      return;
    }
    const match = this.employees().find((employee) => employee.publicId === employeeId);
    if (match) {
      this.employeeSearch.set(`${this.employeeLabel(match)} (${match.employeeCode})`);
    }
  }

  private reload(): void {
    this.refresh.next();
  }

  private handleError(err: unknown): typeof EMPTY {
    this.error.set(resolvePayrollError(err, this.i18n));
    return EMPTY;
  }
}
