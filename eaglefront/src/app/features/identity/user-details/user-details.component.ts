import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { RoleSummary } from '../../../core/models/identity.model';
import type { UsersSummaryDto } from '../../../core/models/users.model';
import { UsersService } from '../../../core/users/users.service';
import {
  AppButtonComponent,
  AppCardComponent,
  AppConfirmDialogComponent,
  AppDetailsPageComponent,
  AppStatusBadgeComponent,
} from '../../../shared/components';
import {
  mapUserListItemToRow,
  type UserAccountStatus,
  type UserManagementRow,
} from '../user-management/user-list.mapper';

@Component({
  selector: 'app-user-details',
  imports: [
    TranslatePipe,
    DatePipe,
    DecimalPipe,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppCardComponent,
    AppStatusBadgeComponent,
    AppConfirmDialogComponent,
  ],
  templateUrl: './user-details.component.html',
  styleUrl: './user-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserDetailsComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly usersApi = inject(UsersService);
  private readonly branchesApi = inject(BranchLookupService);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly row = signal<UserManagementRow | null>(null);
  protected readonly summary = signal<UsersSummaryDto | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly branchSearch = signal('');
  protected readonly branchPage = signal(0);
  protected readonly branchPageSize = 6;
  protected readonly confirmVisible = signal(false);
  protected readonly pendingActiveState = signal<boolean | null>(null);
  protected readonly pendingConfirmUser = signal<UserManagementRow | null>(null);

  protected readonly pageTitle = computed(() => {
    const r = this.row();
    return r ? this.primaryName(r) : this.i18n.translate('userDetails.loading');
  });

  protected readonly pageDescription = computed(() => {
    const r = this.row();
    return r ? `@${r.userName} · ${r.email}` : null;
  });

  protected readonly confirmMessage = computed(() => {
    const active = this.pendingActiveState();
    if (active === true) {
      return this.i18n.translate('userDetails.confirmEnable');
    }
    return this.i18n.translate('userDetails.confirmDisable');
  });

  protected readonly branchFilterQuery = computed(() => this.branchSearch().trim().toLowerCase());

  protected readonly filteredBranches = computed(() => {
    const q = this.branchFilterQuery();
    const all = this.branches();
    if (!q) {
      return all;
    }
    return all.filter((b) => {
      const ar = b.nameAr.toLowerCase();
      const en = b.nameEn.toLowerCase();
      const code = b.code.toLowerCase();
      return ar.includes(q) || en.includes(q) || code.includes(q);
    });
  });

  protected readonly branchPageSlice = computed(() => {
    const list = this.filteredBranches();
    const page = this.branchPage();
    const size = this.branchPageSize;
    const start = page * size;
    return {
      items: list.slice(start, start + size),
      total: list.length,
      totalPages: Math.max(1, Math.ceil(list.length / size)),
      page,
    };
  });

  constructor() {
    const id = this.route.snapshot.paramMap.get('publicId');
    if (!id) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('userDetails.errorNoId'));
      return;
    }
    forkJoin({
      user: this.usersApi.getByPublicId(id),
      summary: this.usersApi.getSummary().pipe(catchError(() => of(null as UsersSummaryDto | null))),
      branches: this.branchesApi.getLookup().pipe(catchError(() => of([] as BranchLookupItem[]))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ user, summary, branches }) => {
          this.row.set(mapUserListItemToRow(user));
          this.summary.set(summary);
          this.branches.set(branches);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.User.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.User.Edit');
  }

  protected primaryName(r: UserManagementRow): string {
    return this.i18n.lang() === 'en' ? r.fullNameEn : r.fullNameAr;
  }

  protected roleLabel(role: RoleSummary): string {
    return this.i18n.lang() === 'en' ? role.nameEn : role.nameAr;
  }

  protected statusLabelKey(st: UserAccountStatus): string {
    const map: Record<UserAccountStatus, string> = {
      active: 'userManagement.statusActive',
      locked: 'userManagement.statusLocked',
      inactive: 'userManagement.statusInactive',
    };
    return map[st];
  }

  protected statusClass(st: UserAccountStatus): string {
    return `ud-status ud-status--${st}`;
  }

  protected statusSeverity(st: UserAccountStatus): 'success' | 'danger' | 'secondary' {
    if (st === 'active') {
      return 'success';
    }
    if (st === 'locked') {
      return 'danger';
    }
    return 'secondary';
  }

  protected securityPercent(r: UserManagementRow): number {
    let n = 0;
    if (r.email?.trim()) {
      n++;
    }
    if (r.phone?.trim()) {
      n++;
    }
    if (r.accountStatus !== 'locked') {
      n++;
    }
    return Math.round((n / 3) * 100);
  }

  protected initials(r: UserManagementRow): string {
    const name = (this.i18n.lang() === 'en' ? r.fullNameEn : r.fullNameAr).trim();
    if (!name) {
      return '?';
    }
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return parts[0]!.slice(0, 2).toUpperCase();
    }
    return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected onBranchSearch(value: string): void {
    this.branchSearch.set(value);
    this.branchPage.set(0);
  }

  protected branchPrev(): void {
    this.branchPage.update((p) => Math.max(0, p - 1));
  }

  protected branchNext(): void {
    const max = this.branchPageSlice().totalPages - 1;
    this.branchPage.update((p) => Math.min(max, p + 1));
  }

  protected activityRows(r: UserManagementRow): { at: string; labelKey: string }[] {
    if (!r.lastLoginAt) {
      return [];
    }
    return [{ at: r.lastLoginAt, labelKey: 'userDetails.activityLogin' }];
  }

  protected confirmDisable(r: UserManagementRow): void {
    if (!this.hasEditPermission() || r.accountStatus === 'inactive') {
      return;
    }
    this.pendingConfirmUser.set(r);
    this.pendingActiveState.set(false);
    this.confirmVisible.set(true);
  }

  protected confirmEnable(r: UserManagementRow): void {
    if (!this.hasEditPermission() || r.accountStatus === 'locked') {
      return;
    }
    this.pendingConfirmUser.set(r);
    this.pendingActiveState.set(true);
    this.confirmVisible.set(true);
  }

  protected executePendingAction(): void {
    const r = this.pendingConfirmUser();
    const active = this.pendingActiveState();
    if (!r || active === null) {
      return;
    }
    this.patchActive(r, active);
  }

  protected closeConfirm(): void {
    if (this.actionBusy()) {
      return;
    }
    this.confirmVisible.set(false);
    this.pendingConfirmUser.set(null);
    this.pendingActiveState.set(null);
  }

  protected editUser(r: UserManagementRow): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/user-management', r.publicId, 'edit']);
  }

  private patchActive(r: UserManagementRow, isActive: boolean): void {
    this.actionBusy.set(true);
    this.error.set(null);
    const request$ = isActive
      ? this.usersApi.updateUser(r.publicId, {
          userName: r.userName,
          fullNameAr: r.fullNameAr,
          fullNameEn: r.fullNameEn,
          email: r.email,
          phone: r.phone,
          isLocked: r.isLocked,
          isActive: true,
        })
      : this.usersApi.deactivateUser(r.publicId);
    request$
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.row.set({
            ...r,
            accountStatus: isActive ? (r.isLocked ? 'locked' : 'active') : 'inactive',
          });
          this.confirmVisible.set(false);
          this.pendingConfirmUser.set(null);
          this.pendingActiveState.set(null);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('userManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
