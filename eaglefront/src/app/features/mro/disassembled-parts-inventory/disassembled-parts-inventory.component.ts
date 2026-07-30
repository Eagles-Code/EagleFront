import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { TeardownOrderStatus } from '../../../core/mro/teardown-order.model';
import { authHasTeardownOrderViewPermission } from '../../../core/mro/teardown-order-permissions';
import { resolveTeardownOrderError } from '../../../core/mro/teardown-order-error.util';
import { TeardownOrdersService } from '../../../core/mro/teardown-orders.service';
import {
  daysSinceTeardown,
  flattenPendingTeardownLines,
  teardownLineStatusBadgeClass,
  teardownLineStatusLabel,
  type FlattenedTeardownLineRow,
} from '../teardown-order.util';

@Component({
  selector: 'app-disassembled-parts-inventory',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './disassembled-parts-inventory.component.html',
  styleUrls: ['./disassembled-parts-inventory.component.scss', '../_mro-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DisassembledPartsInventoryComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(TeardownOrdersService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly rows = signal<FlattenedTeardownLineRow[]>([]);
  protected readonly searchInput = signal('');

  protected readonly filteredRows = computed(() => {
    const q = this.searchInput().trim().toLowerCase();
    const items = this.rows();
    if (!q) {
      return items;
    }
    return items.filter(
      (r) =>
        r.productCode.toLowerCase().includes(q) ||
        r.productNameAr.toLowerCase().includes(q) ||
        r.productNameEn.toLowerCase().includes(q) ||
        r.parentSerialNo.toLowerCase().includes(q) ||
        (r.removedSerialNumber?.toLowerCase().includes(q) ?? false),
    );
  });

  protected readonly stats = computed(() => ({
    total: this.rows().length,
    pending: this.rows().filter((r) => r.lineStatus === 1).length,
  }));

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('disassembledPartsInventory.noPermission'), 'disassembled-parts-inventory-perm-0');
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasTeardownOrderViewPermission(this.auth);
  }

  protected localizedName(nameAr: string, nameEn: string): string {
    return this.i18n.lang() === 'en' ? nameEn || nameAr : nameAr || nameEn;
  }

  protected lineStatusLabel = (s: FlattenedTeardownLineRow['lineStatus']) =>
    teardownLineStatusLabel(this.i18n, s);

  protected lineStatusClass = teardownLineStatusBadgeClass;

  protected daysSince = (row: FlattenedTeardownLineRow) => daysSinceTeardown(row.referenceDate);

  protected onSearch(value: string): void {
    this.searchInput.set(value);
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    forkJoin({
      confirmed: this.api.listPaged({ pageNumber: 1, pageSize: 20, status: TeardownOrderStatus.Confirmed }),
      partial: this.api.listPaged({ pageNumber: 1, pageSize: 20, status: TeardownOrderStatus.PartiallyReinstalled }),
    })
      .pipe(
        switchMap((lists) => {
          const ids = [
            ...(lists.confirmed.items ?? []).map((x) => x.publicId),
            ...(lists.partial.items ?? []).map((x) => x.publicId),
          ];
          if (!ids.length) {
            return of([] as FlattenedTeardownLineRow[]);
          }
          return forkJoin(ids.map((id) => this.api.getByPublicId(id))).pipe(
            map((details) => flattenPendingTeardownLines(details)),
          );
        }),
        catchError((err) => {
          this.error.set(resolveTeardownOrderError(err, this.i18n));
          return of([] as FlattenedTeardownLineRow[]);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (lines) => {
          this.rows.set(lines);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(resolveTeardownOrderError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }
}
