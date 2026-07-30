import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { UserListItemDto } from '../../../core/models/users.model';
import {
  WarehouseCostingMethod,
  type WarehouseDetailDto,
} from '../../../core/models/warehouse.model';
import { UsersService } from '../../../core/users/users.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import {
  WarehouseResponsibilitiesService,
  type WarehouseResponsibilityDto,
} from '../../../core/warehouses/warehouse-responsibilities.service';
import {
  authHasWarehouseResponsibilityCreatePermission,
  authHasWarehouseResponsibilityDeletePermission,
  authHasWarehouseResponsibilityViewPermission,
} from '../../../core/warehouses/warehouse-responsibility-permissions';
import { userListItemDisplayName, localizedPersonName } from '../../../core/identity/user-display';

@Component({
  selector: 'app-warehouse-details',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './warehouse-details.component.html',
  styleUrl: './warehouse-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehouseDetailsComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly responsibilitiesApi = inject(WarehouseResponsibilitiesService);
  private readonly usersApi = inject(UsersService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly WarehouseCostingMethod = WarehouseCostingMethod;
  protected readonly lang = this.i18n.lang;

  protected readonly loading = signal(true);  protected readonly responsibilityMessage = signal<string | null>(null);
  protected readonly assigning = signal(false);
  protected readonly row = signal<WarehouseDetailDto | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly responsibilities = signal<WarehouseResponsibilityDto[]>([]);
  protected readonly users = signal<UserListItemDto[]>([]);
  protected readonly selectedUserPublicId = signal('');

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('warehouseDetails.noPermission'), 'warehouse-details-perm-0');
      }
      if (!this.canViewResponsibilities()) {
        toastPermissionWarning(this.toast, this.i18n.translate('warehouseDetails.noResponsibilityPermission'), 'warehouse-details-perm-1');
      }
    });

    this.branchLookup
      .getLookup()
      .pipe(catchError(() => of([] as BranchLookupItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.branches.set(list));

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.loadUsers();
        this.loadDetail();
      },
      error: () => {
        this.loadUsers();
        this.loadDetail();
      },
    });
  }

  protected hasViewPermission(): boolean {
    return (
      this.auth.hasPermission('Core.Warehouse.View') ||
      this.auth.tokenHasPermission('core.warehouse.view')
    );
  }

  protected hasEditPermission(): boolean {
    return (
      this.auth.hasPermission('Core.Warehouse.Edit') ||
      this.auth.tokenHasPermission('core.warehouse.edit')
    );
  }

  protected canViewResponsibilities(): boolean {
    return authHasWarehouseResponsibilityViewPermission(this.auth);
  }

  protected canAssignResponsibility(): boolean {
    return authHasWarehouseResponsibilityCreatePermission(this.auth);
  }

  protected canRemoveResponsibility(): boolean {
    return authHasWarehouseResponsibilityDeletePermission(this.auth);
  }

  protected userLabel(u: UserListItemDto): string {
    return userListItemDisplayName(u, this.lang());
  }

  protected responsibilityLabel(r: WarehouseResponsibilityDto): string {
    return r.responsibilityLevel === 1
      ? this.i18n.translate('warehouseDetails.responsibilityPrimary')
      : this.i18n.translate('warehouseDetails.responsibilitySecondary');
  }

  protected responsibleDisplayName(r: WarehouseResponsibilityDto): string {
    return localizedPersonName(this.lang(), {
      ar: r.fullNameAr,
      en: r.fullNameEn,
      fallback: r.userName,
    });
  }

  protected primaryName(r: WarehouseDetailDto): string {
    return this.lang() === 'en' ? r.nameEn : r.nameAr;
  }

  protected secondaryName(r: WarehouseDetailDto): string {
    return this.lang() === 'en' ? r.nameAr : r.nameEn;
  }

  protected branchLabel(r: WarehouseDetailDto): string {
    const b = this.branches().find((x) => x.publicId === r.branchPublicId);
    if (b) {
      const name = this.lang() === 'en' ? b.nameEn : b.nameAr;
      return r.branchCode ? `${name} (${r.branchCode})` : name;
    }
    return r.branchCode || r.branchPublicId || '—';
  }

  protected costingLabel(method: number): string {
    if (method === WarehouseCostingMethod.Fifo) {
      return this.i18n.translate('warehouseManagement.costingFifo');
    }
    return this.i18n.translate('warehouseManagement.costingWeighted');
  }

  protected defaultLabel(isDefault: boolean): string {
    return isDefault
      ? this.i18n.translate('warehouseDetails.defaultYes')
      : this.i18n.translate('warehouseDetails.defaultNo');
  }

  protected backToList(): void {
    void this.router.navigateByUrl('/app/inventory-warehouses');
  }

  protected onUserSelected(value: string): void {
    this.selectedUserPublicId.set(value);
  }

  protected assign(level: 1 | 2): void {
    const pid = this.publicId();
    const userPid = this.selectedUserPublicId().trim();
    if (!pid || !userPid || !this.canAssignResponsibility()) {
      return;
    }
    this.assigning.set(true);
    this.responsibilityMessage.set(null);
    this.responsibilitiesApi
      .assign(pid, { userPublicId: userPid, responsibilityLevel: level })
      .pipe(finalize(() => this.assigning.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.responsibilityMessage.set(this.i18n.translate('warehouseDetails.assignSuccess'));
          this.selectedUserPublicId.set('');
          this.loadResponsibilities(pid);
        },
        error: (err: unknown) => {
          this.responsibilityMessage.set(this.resolveAssignError(err));
        },
      });
  }

  protected removeResponsibility(resp: WarehouseResponsibilityDto): void {
    const pid = this.publicId();
    if (!pid || !this.canRemoveResponsibility()) {
      return;
    }
    this.responsibilitiesApi
      .deactivate(pid, resp.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadResponsibilities(pid),
        error: (err: unknown) => this.responsibilityMessage.set(this.resolveAssignError(err)),
      });
  }

  private loadUsers(): void {
    if (!this.canAssignResponsibility()) {
      return;
    }
    this.usersApi
      .listPaged({ pageNumber: 1, pageSize: 200, includeInactive: false })
      .pipe(catchError(() => of({ items: [] as UserListItemDto[], totalCount: 0, pageNumber: 1, pageSize: 200, totalPages: 0 })), takeUntilDestroyed(this.destroyRef))
      .subscribe((p) => this.users.set(p.items ?? []));
  }

  private loadResponsibilities(warehousePublicId: string): void {
    if (!this.canViewResponsibilities()) {
      return;
    }
    this.responsibilitiesApi
      .list(warehousePublicId)
      .pipe(
        catchError(() => of([] as WarehouseResponsibilityDto[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((list) => this.responsibilities.set(list));
  }

  private loadDetail(): void {
    const pid = this.publicId();
    if (!pid || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);    this.warehousesApi
      .getByPublicId(pid)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.row.set(d);
          this.loadResponsibilities(pid);
        },
        error: (err: unknown) => {
          this.row.set(null);
          this.error.set(this.resolveError(err));
        },
      });
  }

  private resolveAssignError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('warehouseDetails.noResponsibilityPermission');
    }
    return this.i18n.translate('warehouseDetails.assignError');
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('warehouseDetails.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
