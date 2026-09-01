import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { DecimalFormatPipe } from '../../../../core/currency';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { authHasSalesInvoiceEditPermission, authHasSalesInvoiceViewPermission } from '../../../../core/sales/sales-invoice-permissions';
import {
  SalesRepresentativesService,
  type SalesRepresentativeListItemDto,
} from '../../../../core/sales/sales-representatives.service';

@Component({
  selector: 'app-sales-representative-management',
  imports: [TranslatePipe, DecimalPipe, FormsModule,
    DecimalFormatPipe,
  ],
  templateUrl: './sales-representative-management.component.html',
  styleUrl: './sales-representative-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesRepresentativeManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly api = inject(SalesRepresentativesService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);  protected readonly message = signal<string | null>(null);
  protected readonly rows = signal<SalesRepresentativeListItemDto[]>([]);
  protected readonly showForm = signal(false);
  protected readonly code = signal('');
  protected readonly nameAr = signal('');
  protected readonly nameEn = signal('');
  protected readonly commissionPercent = signal(0);

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('salesRepManagement.noPermission'), 'sales-representative-management-perm-0');
      }
    });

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
    this.saving.set(true);    this.api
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
      .subscribe((rows) => this.rows.set(rows));
  }
}
