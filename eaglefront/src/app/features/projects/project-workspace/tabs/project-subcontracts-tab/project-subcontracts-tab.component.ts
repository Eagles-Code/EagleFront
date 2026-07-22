import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, map, type Observable } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../../../core/forms/form-field-footer.component';
import {
  clearFormValidationReveal,
  revealFormValidationErrors,
} from '../../../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../../core/i18n/translate.pipe';
import type { PartnerListItemDto } from '../../../../../core/models/partner.model';
import { PartnerType } from '../../../../../core/models/partner.model';
import type { ProductLookupItem } from '../../../../../core/models/product.model';
import type {
  ProjectSubcontractListItemDto,
  ProjectSubcontractValuationListItemDto,
} from '../../../../../core/models/project.model';
import { ProjectDocumentWorkflowStatus, ProjectSubcontractStatus } from '../../../../../core/models/project.model';
import type { UnitLookupItem } from '../../../../../core/models/unit.model';
import type { WarehouseLookupItem } from '../../../../../core/models/warehouse.model';
import { PartnersService } from '../../../../../core/partners/partners.service';
import { ProductsService } from '../../../../../core/products/products.service';
import { ProjectSubcontractValuationsService } from '../../../../../core/projects/project-subcontract-valuations.service';
import { ProjectSubcontractsService } from '../../../../../core/projects/project-subcontracts.service';
import { ProjectsService } from '../../../../../core/projects/projects.service';
import {
  PROJECT_SUBCONTRACT_PERMISSIONS,
  PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS,
  authCanCreateOrEditProjectResource,
  authHasProjectPermission,
} from '../../../../../core/projects/project-permissions';
import { UnitsService } from '../../../../../core/units/units.service';
import { WarehousesService } from '../../../../../core/warehouses/warehouses.service';
import {
  projectDocumentWorkflowStatusLabel,
  projectSubcontractStatusLabel,
  resolveProjectWorkspaceError,
} from '../../../project.util';
import { bilingualName, workspaceProjectPublicId } from '../../project-workspace-tab.util';
import {
  PROJECT_WORKSPACE_FIELD_ERRORS,
  positiveAmountValidator,
  requiredNonEmptyGuidValidator,
  retentionPercentValidator,
} from '../../project-workspace-form.util';

@Component({
  selector: 'app-project-subcontracts-tab',
  imports: [TranslatePipe, DecimalPipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './project-subcontracts-tab.component.html',
  styleUrl: './project-subcontracts-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectSubcontractsTabComponent {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProjectSubcontractsService);
  private readonly valuationsApi = inject(ProjectSubcontractValuationsService);
  private readonly projectsApi = inject(ProjectsService);
  private readonly partnersApi = inject(PartnersService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);

  protected readonly fieldErrors = PROJECT_WORKSPACE_FIELD_ERRORS;
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly rows = signal<ProjectSubcontractListItemDto[]>([]);
  protected readonly valuations = signal<ProjectSubcontractValuationListItemDto[]>([]);
  protected readonly suppliers = signal<PartnerListItemDto[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly filter = signal<'all' | 'active' | 'draft' | 'completed'>('all');
  protected readonly showModal = signal(false);
  protected readonly showValuationModal = signal(false);
  protected readonly showPostModal = signal(false);
  protected readonly showAgreementFieldErrors = signal(false);
  protected readonly showValuationFieldErrors = signal(false);
  protected readonly showPostFieldErrors = signal(false);
  protected postValuationId = '';

  protected readonly agreementForm = this.fb.group({
    supplierPartnerPublicId: ['', requiredNonEmptyGuidValidator()],
    contractValue: [null as number | null, positiveAmountValidator()],
    retentionPercentage: [10, retentionPercentValidator()],
  });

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

  protected readonly filtered = computed(() => {
    const f = this.filter();
    const items = this.rows();
    if (f === 'all') {
      return items;
    }
    if (f === 'active') {
      return items.filter((r) => r.status === ProjectSubcontractStatus.Active);
    }
    if (f === 'draft') {
      return items.filter((r) => r.status === ProjectSubcontractStatus.Draft);
    }
    return items.filter((r) => r.status === ProjectSubcontractStatus.Completed);
  });

  constructor() {
    this.load();
  }

  protected activeAgreements(): ProjectSubcontractListItemDto[] {
    return this.rows().filter((r) => r.status === ProjectSubcontractStatus.Active);
  }

  protected supplierLabel(partner: PartnerListItemDto): string {
    const name = bilingualName(this.i18n.lang(), partner.nameAr, partner.nameEn);
    return partner.code ? `${partner.code} — ${name}` : name;
  }

  protected rowSupplierLabel(row: ProjectSubcontractListItemDto): string {
    const name = bilingualName(this.i18n.lang(), row.supplierNameAr, row.supplierNameEn);
    if (name.trim()) {
      return name;
    }
    const partner = this.suppliers().find((p) => p.publicId === row.supplierPartnerPublicId);
    return partner ? this.supplierLabel(partner) : row.supplierPartnerPublicId;
  }

  protected lookupLabel(nameAr: string, nameEn: string, code?: string): string {
    const name = bilingualName(this.i18n.lang(), nameAr, nameEn);
    return code ? `${code} — ${name}` : name;
  }

  protected statusLabel(s: number): string {
    return projectSubcontractStatusLabel(s as never, this.i18n);
  }

  protected statusBadgeClass(s: number): string {
    switch (s) {
      case ProjectSubcontractStatus.Active:
        return 'pws-badge--success';
      case ProjectSubcontractStatus.Completed:
        return 'pws-badge--info';
      case ProjectSubcontractStatus.Draft:
        return 'pws-badge--muted';
      case ProjectSubcontractStatus.Cancelled:
        return 'pws-badge--danger';
      default:
        return 'pws-badge--warning';
    }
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

  protected compliancePercent(row: ProjectSubcontractListItemDto): number {
    if (row.contractValue <= 0) {
      return 0;
    }
    const billed = this.valuations()
      .filter(
        (v) =>
          v.agreementPublicId === row.publicId &&
          (v.status === ProjectDocumentWorkflowStatus.Approved ||
            v.status === ProjectDocumentWorkflowStatus.Posted),
      )
      .reduce((sum, v) => sum + v.grossAmount, 0);
    return Math.min(100, Math.round((billed / row.contractValue) * 100));
  }

  protected complianceBarClass(pct: number): string {
    if (pct >= 100) {
      return 'pws-progress__bar';
    }
    if (pct >= 75) {
      return 'pws-progress__bar';
    }
    if (pct >= 50) {
      return 'pws-progress__bar pws-progress__bar--warning';
    }
    return 'pws-progress__bar pws-progress__bar--danger';
  }

  protected canCreate(): boolean {
    return authCanCreateOrEditProjectResource(
      this.auth,
      PROJECT_SUBCONTRACT_PERMISSIONS.create,
      PROJECT_SUBCONTRACT_PERMISSIONS.edit,
    );
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_SUBCONTRACT_PERMISSIONS.edit);
  }

  protected canApprove(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_SUBCONTRACT_PERMISSIONS.approve);
  }

  protected canCreateValuation(): boolean {
    return authCanCreateOrEditProjectResource(
      this.auth,
      PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS.create,
      PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS.edit,
    );
  }

  protected canEditValuation(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS.edit);
  }

  protected canApproveValuation(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS.approve);
  }

  protected openCreate(): void {
    clearFormValidationReveal(this.showAgreementFieldErrors);
    this.actionError.set(null);
    this.agreementForm.reset({
      supplierPartnerPublicId: this.suppliers()[0]?.publicId ?? '',
      contractValue: null,
      retentionPercentage: 10,
    });
    this.showModal.set(true);
  }

  protected openValuationCreate(): void {
    clearFormValidationReveal(this.showValuationFieldErrors);
    this.actionError.set(null);
    this.valuationForm.reset({
      agreementPublicId: this.activeAgreements()[0]?.publicId ?? '',
      valuationDate: new Date().toISOString().slice(0, 10),
      grossAmount: null,
      retentionAmount: 0,
    });
    this.showValuationModal.set(true);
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

  protected save(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    if (this.agreementForm.invalid) {
      revealFormValidationErrors(this.agreementForm, this.showAgreementFieldErrors);
      return;
    }
    const raw = this.agreementForm.getRawValue();
    this.api
      .create(projectPublicId, {
        supplierPartnerPublicId: raw.supplierPartnerPublicId ?? '',
        contractValue: Number(raw.contractValue),
        retentionPercentage: raw.retentionPercentage ?? 10,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showAgreementFieldErrors);
          this.actionError.set(null);
          this.showModal.set(false);
          this.load();
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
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
          this.showValuationModal.set(false);
          this.loadValuations();
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected activate(id: string): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.api
      .activate(projectPublicId, id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actionError.set(null);
          this.load();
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
          this.loadValuations();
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
          this.loadValuations();
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected load(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin({
      project: this.projectsApi.getByPublicId(projectPublicId),
      agreements: this.api.list(projectPublicId),
      valuations: this.valuationsApi.list(projectPublicId),
      suppliers: this.loadSuppliers(),
      products: this.productsApi.lookup(),
      units: this.unitsApi.lookup(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ project, agreements, valuations, suppliers, products, units }) => {
          this.rows.set(agreements);
          this.valuations.set(valuations);
          this.suppliers.set(suppliers);
          this.products.set(products);
          this.units.set(units);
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

  private loadSuppliers(): Observable<PartnerListItemDto[]> {
    const query = { pageNumber: 1, pageSize: 500, includeInactive: false as const };
    return forkJoin({
      suppliers: this.partnersApi.listPaged({ ...query, partnerType: PartnerType.Supplier }),
      both: this.partnersApi.listPaged({ ...query, partnerType: PartnerType.Both }),
    }).pipe(
      map(({ suppliers, both }) => {
        const merged = [...(suppliers.items ?? []), ...(both.items ?? [])];
        const seen = new Set<string>();
        return merged.filter((partner) => {
          if (seen.has(partner.publicId)) {
            return false;
          }
          seen.add(partner.publicId);
          return true;
        });
      }),
    );
  }

  private loadValuations(): void {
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

  protected readonly SubcontractStatus = ProjectSubcontractStatus;
  protected readonly ValuationStatus = ProjectDocumentWorkflowStatus;
}
