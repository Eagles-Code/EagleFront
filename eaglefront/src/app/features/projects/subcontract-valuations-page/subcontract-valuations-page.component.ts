import { DecimalPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import {
  clearFormValidationReveal,
  revealFormValidationErrors,
} from '../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProductLookupItem } from '../../../core/models/product.model';
import type {
  ProjectSubcontractListItemDto,
  ProjectSubcontractValuationListItemDto,
} from '../../../core/models/project.model';
import { ProjectDocumentWorkflowStatus, ProjectSubcontractStatus } from '../../../core/models/project.model';
import type { UnitLookupItem } from '../../../core/models/unit.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { ProductsService } from '../../../core/products/products.service';
import { ProjectSubcontractValuationsService } from '../../../core/projects/project-subcontract-valuations.service';
import { ProjectSubcontractsService } from '../../../core/projects/project-subcontracts.service';
import { ProjectsService } from '../../../core/projects/projects.service';
import {
  PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS,
  authCanCreateOrEditProjectResource,
  authHasProjectPermission,
} from '../../../core/projects/project-permissions';
import { UnitsService } from '../../../core/units/units.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import {
  projectDocumentWorkflowStatusLabel,
  resolveProjectWorkspaceError,
} from '../project.util';
import { bilingualName, workspaceProjectPublicId } from '../project-workspace/project-workspace-tab.util';
import {
  PROJECT_WORKSPACE_FIELD_ERRORS,
  positiveAmountValidator,
  requiredNonEmptyGuidValidator,
} from '../project-workspace/project-workspace-form.util';

@Component({
  selector: 'app-subcontract-valuations-page',
  imports: [TranslatePipe, DecimalPipe, DatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './subcontract-valuations-page.component.html',
  styleUrl: './subcontract-valuations-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubcontractValuationsPageComponent {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly agreementsApi = inject(ProjectSubcontractsService);
  private readonly valuationsApi = inject(ProjectSubcontractValuationsService);
  private readonly projectsApi = inject(ProjectsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);

  protected readonly fieldErrors = PROJECT_WORKSPACE_FIELD_ERRORS;
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly agreements = signal<ProjectSubcontractListItemDto[]>([]);
  protected readonly valuations = signal<ProjectSubcontractValuationListItemDto[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly selectedAgreementId = signal('');
  protected readonly showModal = signal(false);
  protected readonly showPostModal = signal(false);
  protected readonly showValuationFieldErrors = signal(false);
  protected readonly showPostFieldErrors = signal(false);
  protected postValuationId = '';

  protected readonly valuationForm = this.fb.group({
    agreementPublicId: ['', requiredNonEmptyGuidValidator()],
    valuationDate: [new Date().toISOString().slice(0, 10), Validators.required],
    grossAmount: [null as number | null, positiveAmountValidator()],
    retentionAmount: [0, [Validators.required, Validators.min(0)]],
  });

  protected readonly postForm = this.fb.nonNullable.group({
    warehousePublicId: ['', requiredNonEmptyGuidValidator()],
    serviceProductPublicId: ['', requiredNonEmptyGuidValidator()],
    unitPublicId: ['', requiredNonEmptyGuidValidator()],
    invoiceDate: [new Date().toISOString().slice(0, 10), Validators.required],
  });

  protected readonly selectedAgreement = computed(() => {
    const id = this.selectedAgreementId();
    return this.agreements().find((a) => a.publicId === id) ?? this.activeAgreements()[0] ?? null;
  });

  protected readonly agreementValuations = computed(() => {
    const agreement = this.selectedAgreement();
    if (!agreement) {
      return [];
    }
    return this.valuations().filter((v) => v.agreementPublicId === agreement.publicId);
  });

  protected readonly previousValuationsTotal = computed(() =>
    this.agreementValuations()
      .filter(
        (v) =>
          v.status === ProjectDocumentWorkflowStatus.Approved ||
          v.status === ProjectDocumentWorkflowStatus.Posted,
      )
      .reduce((sum, v) => sum + v.netAmount, 0),
  );

  protected readonly contractValue = computed(() => this.selectedAgreement()?.contractValue ?? 0);

  protected readonly previousPercent = computed(() => {
    const total = this.contractValue();
    if (total <= 0) {
      return 0;
    }
    return Math.round((this.previousValuationsTotal() / total) * 100);
  });

  constructor() {
    this.load();
  }

  protected readonly lang = computed(() => this.i18n.lang());

  protected activeAgreements(): ProjectSubcontractListItemDto[] {
    return this.agreements().filter((a) => a.status === ProjectSubcontractStatus.Active);
  }

  protected agreementLabel(row: ProjectSubcontractListItemDto): string {
    const name = bilingualName(this.i18n.lang(), row.supplierNameAr, row.supplierNameEn);
    return row.documentNo ? `${row.documentNo} — ${name || row.supplierCode}` : name || row.supplierCode;
  }

  protected lookupLabel(nameAr: string, nameEn: string, code?: string): string {
    const name = bilingualName(this.i18n.lang(), nameAr, nameEn);
    return code ? `${code} — ${name}` : name;
  }

  protected valuationStatusLabel(s: number): string {
    return projectDocumentWorkflowStatusLabel(s as never, this.i18n);
  }

  protected valuationStatusBadgeClass(s: number): string {
    switch (s) {
      case ProjectDocumentWorkflowStatus.Approved:
      case ProjectDocumentWorkflowStatus.Posted:
        return 'pws-badge--success';
      case ProjectDocumentWorkflowStatus.PendingApproval:
        return 'pws-badge--warning';
      case ProjectDocumentWorkflowStatus.Cancelled:
        return 'pws-badge--danger';
      default:
        return 'pws-badge--muted';
    }
  }

  protected canCreate(): boolean {
    return authCanCreateOrEditProjectResource(
      this.auth,
      PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS.create,
      PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS.edit,
    );
  }

  protected canApprove(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS.approve);
  }

  protected selectAgreement(id: string): void {
    this.selectedAgreementId.set(id);
  }

  protected openCreate(): void {
    const agreement = this.selectedAgreement();
    clearFormValidationReveal(this.showValuationFieldErrors);
    this.actionError.set(null);
    this.valuationForm.reset({
      agreementPublicId: agreement?.publicId ?? '',
      valuationDate: new Date().toISOString().slice(0, 10),
      grossAmount: null,
      retentionAmount: 0,
    });
    this.showModal.set(true);
  }

  protected openPost(id: string): void {
    this.postValuationId = id;
    clearFormValidationReveal(this.showPostFieldErrors);
    this.postForm.reset({
      warehousePublicId: this.warehouses()[0]?.publicId ?? '',
      serviceProductPublicId: this.products()[0]?.publicId ?? '',
      unitPublicId: this.units()[0]?.publicId ?? '',
      invoiceDate: new Date().toISOString().slice(0, 10),
    });
    this.showPostModal.set(true);
  }

  protected saveValuation(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    if (this.valuationForm.invalid) {
      revealFormValidationErrors(this.valuationForm, this.showValuationFieldErrors);
      return;
    }
    const raw = this.valuationForm.getRawValue();
    this.valuationsApi
      .create(projectPublicId, {
        agreementPublicId: raw.agreementPublicId ?? '',
        valuationDate: raw.valuationDate ?? '',
        grossAmount: Number(raw.grossAmount),
        retentionAmount: raw.retentionAmount ?? 0,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showValuationFieldErrors);
          this.actionError.set(null);
          this.showModal.set(false);
          this.reloadValuations();
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected approveValuation(id: string): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.valuationsApi
      .approve(projectPublicId, id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actionError.set(null);
          this.reloadValuations();
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected postValuation(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId || !this.postValuationId) {
      return;
    }
    if (this.postForm.invalid) {
      revealFormValidationErrors(this.postForm, this.showPostFieldErrors);
      return;
    }
    const raw = this.postForm.getRawValue();
    this.valuationsApi
      .post(projectPublicId, this.postValuationId, {
        warehousePublicId: raw.warehousePublicId,
        serviceProductPublicId: raw.serviceProductPublicId,
        unitPublicId: raw.unitPublicId,
        invoiceDate: raw.invoiceDate,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showPostFieldErrors);
          this.actionError.set(null);
          this.showPostModal.set(false);
          this.reloadValuations();
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected exportCsv(): void {
    const headers = [
      this.i18n.translate('projectWorkspace.colDate'),
      this.i18n.translate('projectWorkspace.colStatus'),
      this.i18n.translate('projectSubcontractValuations.colGross'),
      this.i18n.translate('projectSubcontractValuations.colNet'),
    ];
    const lines = this.agreementValuations().map((row) =>
      [row.valuationDate, this.valuationStatusLabel(row.status), String(row.grossAmount), String(row.netAmount)]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = '\uFEFF' + [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'subcontract-valuations.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  private load(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      this.loading.set(false);
      this.loadError.set(this.i18n.translate('projectScopePicker.missingProject'));
      return;
    }
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin({
      project: this.projectsApi.getByPublicId(projectPublicId),
      agreements: this.agreementsApi.list(projectPublicId),
      valuations: this.valuationsApi.list(projectPublicId),
      products: this.productsApi.lookup(),
      units: this.unitsApi.lookup(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ project, agreements, valuations, products, units }) => {
          this.agreements.set(agreements);
          this.valuations.set(valuations);
          this.products.set(products);
          this.units.set(units);
          const active = agreements.filter((a) => a.status === ProjectSubcontractStatus.Active);
          this.selectedAgreementId.set(active[0]?.publicId ?? '');
          this.warehousesApi
            .lookup({ branchPublicId: project.branchPublicId })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (items) => this.warehouses.set(items),
              error: () => this.warehouses.set([]),
            });
          this.loading.set(false);
        },
        error: (err) => {
          this.loadError.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  private reloadValuations(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.valuationsApi
      .list(projectPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.valuations.set(items),
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected readonly ValuationStatus = ProjectDocumentWorkflowStatus;
}
