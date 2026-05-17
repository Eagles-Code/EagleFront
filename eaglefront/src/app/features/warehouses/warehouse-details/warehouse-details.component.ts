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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import {
  WarehouseCostingMethod,
  type WarehouseDetailDto,
} from '../../../core/models/warehouse.model';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';

@Component({
  selector: 'app-warehouse-details',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './warehouse-details.component.html',
  styleUrl: './warehouse-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehouseDetailsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly WarehouseCostingMethod = WarehouseCostingMethod;
  protected readonly lang = this.i18n.lang;

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly row = signal<WarehouseDetailDto | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  constructor() {
    this.branchLookup
      .getLookup()
      .pipe(catchError(() => of([] as BranchLookupItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.branches.set(list));

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.loadDetail(),
      error: () => this.loadDetail(),
    });
  }

  protected hasViewPermission(): boolean {
    return this.auth.hasPermission('Core.Warehouse.View');
  }

  protected hasEditPermission(): boolean {
    return this.auth.hasPermission('Core.Warehouse.Edit');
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

  private loadDetail(): void {
    const pid = this.publicId();
    if (!pid || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.warehousesApi
      .getByPublicId(pid)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.row.set(d),
        error: (err: unknown) => {
          this.row.set(null);
          this.error.set(this.resolveError(err));
        },
      });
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
