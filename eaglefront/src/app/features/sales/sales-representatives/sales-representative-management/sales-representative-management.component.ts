import {
  DecimalPipe,
} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
} from '@angular/core/rxjs-interop';
import {
  FormsModule,
} from '@angular/forms';
import {
  catchError,
  finalize,
  of,
} from 'rxjs';
import {
  AuthService,
} from '../../../../core/auth/auth.service';
import {
  I18nService,
} from '../../../../core/i18n/i18n.service';
import {
  TranslatePipe,
} from '../../../../core/i18n/translate.pipe';
import {
  authHasSalesInvoiceEditPermission,
  authHasSalesInvoiceViewPermission,
} from '../../../../core/sales/sales-invoice-permissions';
import {
  SalesRepresentativesService,
  type SalesRepresentativeListItemDto,
} from '../../../../core/sales/sales-representatives.service';
import {
  AppButtonComponent,
  AppIconButtonComponent,
  AppListPageComponent,
  AppStatisticCardComponent,
  AppStatusBadgeComponent,
  AppTableCellDirective,
  AppTableComponent,
  type AppTableColumn,
} from '../../../../shared/components';

type SalesRepRow = SalesRepresentativeListItemDto & { displayName: string };

@Component({
  selector: 'app-sales-representative-management',
  imports: [
    TranslatePipe,
    DecimalPipe,
    FormsModule,
    AppTableComponent,
    AppTableCellDirective,
    AppButtonComponent,
    AppIconButtonComponent,
    AppListPageComponent,
    AppStatisticCardComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './sales-representative-management.component.html',
  styleUrl: './sales-representative-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesRepresentativeManagementComponent {
  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
  }

  private readonly api = inject(SalesRepresentativesService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly rows = signal<SalesRepRow[]>([]);
  protected readonly showForm = signal(false);
  protected readonly code = signal('');
  protected readonly nameAr = signal('');
  protected readonly nameEn = signal('');
  protected readonly commissionPercent = signal(0);

  protected readonly columns = computed<AppTableColumn[]>(() => [
    { field: 'code', header: this.i18n.translate('salesRepManagement.code'), sortable: true, filter: 'text', minWidth: '8rem' },
    { field: 'displayName', header: this.i18n.translate('salesRepManagement.name'), minWidth: '12rem' },
    {
      field: 'defaultCommissionPercent',
      header: this.i18n.translate('salesRepManagement.commissionPercent'),
      minWidth: '8rem',
    },
    { field: 'isActive', header: this.i18n.translate('salesRepManagement.status'), filter: 'boolean', minWidth: '8rem' },
  ]);

  constructor() {
    this.reload();
  }

  protected hasViewPermission(): boolean {
    return authHasSalesInvoiceViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasSalesInvoiceEditPermission(this.auth);
  }

  protected name(row: SalesRepresentativeListItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
  }

  protected save(): void {
    if (!this.code().trim() || !this.nameAr().trim() || !this.nameEn().trim()) {
      this.error.set(this.i18n.translate('salesRepManagement.validationRequired'));
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api
      .create({
        code: this.code().trim(),
        nameAr: this.nameAr().trim(),
        nameEn: this.nameEn().trim(),
        defaultCommissionPercent: this.commissionPercent(),
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('salesRepManagement.saveError'));
          return of(null);
        }),
      )
      .subscribe((id) => {
        if (!id) return;
        this.message.set(this.i18n.translate('salesRepManagement.saveSuccess'));
        this.showForm.set(false);
        this.code.set('');
        this.nameAr.set('');
        this.nameEn.set('');
        this.commissionPercent.set(0);
        this.reload();
      });
  }

  private reload(): void {
    this.loading.set(true);
    this.api
      .list(false)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('salesRepManagement.loadError'));
          return of([] as SalesRepresentativeListItemDto[]);
        }),
      )
      .subscribe((rows) =>
        this.rows.set(
          rows.map((r) => ({
            ...r,
            displayName: this.name(r),
          })),
        ),
      );
  }
}
