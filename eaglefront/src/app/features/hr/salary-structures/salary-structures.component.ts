import { createToastErrorSignal, createToastSuccessSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { ToastService } from '../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, Subject, forkJoin } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { PayrollDomainService } from '../../../core/hr/payroll-domain.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { PayrollCrudRow, SalaryRuleDto, SalaryStructureDto, SalaryStructureListItemDto } from '../../../core/models/payroll-domain.model';
import { translateSalaryRuleAmountType, translateSalaryRuleConditionType } from '../payroll.util';
@Component({
  selector: 'app-salary-structures',
  imports: [ReactiveFormsModule, FormFieldFooterComponent, TranslatePipe,
    AppPaginationNavComponent,
  ],
  templateUrl: './salary-structures.component.html',
  styleUrls: ['../payroll-shared.scss', './salary-structures.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalaryStructuresComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly api = inject(PayrollDomainService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly i18n = inject(I18nService);
  private readonly refresh = new Subject<void>();

  protected readonly loading = signal(false);
  protected readonly detailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly rows = signal<SalaryStructureListItemDto[]>([]);
  protected readonly selected = signal<SalaryStructureDto | null>(null);
  protected readonly structureTypes = signal<PayrollCrudRow[]>([]);
  protected readonly totalPages = signal(0);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = 10;
  protected readonly showForm = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly showFieldErrors = signal(false);
  protected readonly rules = computed<SalaryRuleDto[]>(() => this.selected()?.rules ?? []);

  protected readonly form = this.fb.nonNullable.group({
    structureTypePublicId: ['', Validators.required],
    name: ['', Validators.required],
  });

  constructor() {
    this.refresh
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          return forkJoin({
            structures: this.api.listSalaryStructures({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
            }),
            structureTypes: this.api.listCrud('hr/salary-structure-types', {
              pageNumber: 1,
              pageSize: 100,
            }),
          }).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ structures, structureTypes }) => {
          this.rows.set(structures.items);
          this.totalPages.set(structures.totalPages);
          this.structureTypes.set(structureTypes.items);
          if (!this.selected() && structures.items.length > 0) {
            this.openDetail(structures.items[0]);
          }
        },
        error: (err: unknown) => this.handleError(err),
      });

    afterNextRender(() => this.reload());
  }

  protected typeName(publicId: string): string {
    const row = this.structureTypes().find((item) => item['publicId'] === publicId);
    const name = row?.['name'];
    return typeof name === 'string' ? name : publicId;
  }

  protected rowId(row: PayrollCrudRow): string {
    const id = row['publicId'];
    return typeof id === 'string' ? id : '';
  }

  protected conditionTypeLabel(type: SalaryRuleDto['conditionType']): string {
    return translateSalaryRuleConditionType(this.i18n, type);
  }

  protected amountTypeLabel(type: SalaryRuleDto['amountType']): string {
    return translateSalaryRuleAmountType(this.i18n, type);
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.form.reset({ structureTypePublicId: '', name: '' });
    this.showFieldErrors.set(false);
    this.showForm.set(true);
  }

  protected openEdit(row: SalaryStructureListItemDto): void {
    this.editingId.set(row.publicId);
    this.form.reset({
      structureTypePublicId: row.structureTypePublicId,
      name: row.name,
    });
    this.showFieldErrors.set(false);
    this.showForm.set(true);
  }

  protected cancelForm(): void {
    this.showForm.set(false);
    this.editingId.set(null);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const editId = this.editingId();
    this.saving.set(true);
    const request = editId
      ? this.api.updateSalaryStructure(editId, raw)
      : this.api.createSalaryStructure(raw);
    request.pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.success.set(this.i18n.translate('payrollSetup.structures.saved'));
        this.showForm.set(false);
        this.editingId.set(null);
        this.reload();
      },
      error: (err: unknown) => this.handleError(err),
    });
  }

  protected deleteRow(row: SalaryStructureListItemDto): void {
    if (!globalThis.confirm?.(this.i18n.translate('payrollSetup.structures.deleteConfirm'))) return;
    this.api.deleteSalaryStructure(row.publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.success.set(this.i18n.translate('payrollSetup.structures.deleted'));
        if (this.selected()?.publicId === row.publicId) this.selected.set(null);
        this.reload();
      },
      error: (err: unknown) => this.handleError(err),
    });
  }

  protected openDetail(row: SalaryStructureListItemDto): void {
    this.detailLoading.set(true);
    this.api
      .getSalaryStructure(row.publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => this.selected.set(detail),
        error: (err: unknown) => this.handleError(err),
      });
  }

  protected goToPage(page: number): void {
    this.pageIndex.set(page);
    this.reload();
  }

  private reload(): void {
    this.refresh.next();
  }

  private handleError(err: unknown): typeof EMPTY {
    const message = err instanceof Error && err.message ? err.message : this.i18n.translate('payrollSetup.structures.requestFailed');
    this.error.set(message);
    return EMPTY;
  }
}
