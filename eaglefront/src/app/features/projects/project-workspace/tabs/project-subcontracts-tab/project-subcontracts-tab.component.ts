import { DatePipe, DecimalPipe } from '@angular/common';
import { AppPaginationNavComponent } from '../../../../../core/ui/app-pagination-nav.component';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppDateInputComponent } from '../../../../../core/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, map, startWith, type Observable } from 'rxjs';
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
  ProjectSubcontractSummaryDto,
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

const PAGE_SIZE = 10;

@Component({
  selector: 'app-project-subcontracts-tab',
  imports: [TranslatePipe, DecimalPipe, DatePipe, ReactiveFormsModule, FormFieldFooterComponent,
    AppPaginationNavComponent,
  
    AppDateInputComponent,
  ],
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
  protected readonly pageSize = PAGE_SIZE;
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly rows = signal<ProjectSubcontractListItemDto[]>([]);
  protected readonly summary = signal<ProjectSubcontractSummaryDto>({
    totalCount: 0,
    totalContractValue: 0,
    draftCount: 0,
    activeSupplierCount: 0,
    committedPercent: 0,
  });
  protected readonly valuations = signal<ProjectSubcontractValuationListItemDto[]>([]);
  protected readonly suppliers = signal<PartnerListItemDto[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly filter = signal<'all' | 'active' | 'draft' | 'completed'>('all');
  protected readonly searchQuery = signal('');
  protected readonly pageIndex = signal(0);
  protected readonly showDrawer = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly showValuationModal = signal(false);
  protected readonly showPostModal = signal(false);
  protected readonly showAgreementFieldErrors = signal(false);
  protected readonly showValuationFieldErrors = signal(false);
  protected readonly showPostFieldErrors = signal(false);
  protected readonly saving = signal(false);
  protected readonly openMenuId = signal<string | null>(null);
  protected postValuationId = '';

  protected readonly agreementForm = this.fb.group({
    supplierPartnerPublicId: ['', requiredNonEmptyGuidValidator()],
    startDate: [''],
    endDate: [''],
    description: [''],
    paymentTerms: [''],
    contractValue: [null as number | null, positiveAmountValidator()],
    retentionPercentage: [10, retentionPercentValidator()],
  });

  protected readonly startDateValue = toSignal(
    this.agreementForm.controls.startDate.valueChanges.pipe(
      startWith(this.agreementForm.controls.startDate.value),
      map((v) => String(v ?? '').slice(0, 10)),
    ),
    { initialValue: String(this.agreementForm.controls.startDate.value ?? '') },
  );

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
    const q = this.searchQuery().trim().toLowerCase();
    let items = this.rows();
    if (f === 'active') {
      items = items.filter((r) => r.status === ProjectSubcontractStatus.Active);
    } else if (f === 'draft') {
      items = items.filter((r) => r.status === ProjectSubcontractStatus.Draft);
    } else if (f === 'completed') {
      items = items.filter((r) => r.status === ProjectSubcontractStatus.Completed);
    }
    if (q) {
      items = items.filter((row) => {
        const name = bilingualName(this.i18n.lang(), row.supplierNameAr, row.supplierNameEn).toLowerCase();
        return (
          name.includes(q) ||
          row.supplierCode.toLowerCase().includes(q) ||
          (row.description ?? '').toLowerCase().includes(q) ||
          row.documentNo.toLowerCase().includes(q)
        );
      });
    }
    return items;
  });

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)));

  protected readonly pageSlice = computed(() => {
    const total = this.filtered().length;
    const idx = Math.min(this.pageIndex(), Math.max(0, this.totalPages() - 1));
    const slice = this.filtered().slice(idx * PAGE_SIZE, (idx + 1) * PAGE_SIZE);
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    return { from: idx * PAGE_SIZE + 1, to: Math.min(total, (idx + 1) * PAGE_SIZE), idx, slice };
  });

  protected readonly committedPercentLabel = computed(() =>
    Math.round(this.summary().committedPercent).toString(),
  );

  constructor() {
    this.load();
  }

  protected lang(): string {
    return this.i18n.lang();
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
        return 'pws-badge--warning';
      case ProjectSubcontractStatus.Cancelled:
        return 'pws-badge--danger';
      default:
        return 'pws-badge--muted';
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

  protected canDelete(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_SUBCONTRACT_PERMISSIONS.delete);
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

  protected canApproveValuation(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS.approve);
  }

  protected setFilter(value: 'all' | 'active' | 'draft' | 'completed'): void {
    this.filter.set(value);
    this.pageIndex.set(0);
  }

  protected setSearch(value: string): void {
    this.searchQuery.set(value);
    this.pageIndex.set(0);
  }

  protected goPage(index: number): void {
    if (index < 0 || index >= this.totalPages()) {
      return;
    }
    this.pageIndex.set(index);
    this.openMenuId.set(null);
  }

  protected toggleMenu(id: string): void {
    this.openMenuId.update((current) => (current === id ? null : id));
  }

  protected closeMenu(): void {
    this.openMenuId.set(null);
  }

  protected openCreate(): void {
    this.editingId.set(null);
    clearFormValidationReveal(this.showAgreementFieldErrors);
    this.actionError.set(null);
    this.agreementForm.reset({
      supplierPartnerPublicId: this.suppliers()[0]?.publicId ?? '',
      startDate: '',
      endDate: '',
      description: '',
      paymentTerms: '',
      contractValue: null,
      retentionPercentage: 10,
    });
    this.showDrawer.set(true);
  }

  protected openEdit(row: ProjectSubcontractListItemDto): void {
    if (row.status !== ProjectSubcontractStatus.Draft) {
      return;
    }
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.editingId.set(row.publicId);
    clearFormValidationReveal(this.showAgreementFieldErrors);
    this.actionError.set(null);
    this.showDrawer.set(true);
    this.closeMenu();
    this.api
      .getByPublicId(projectPublicId, row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.agreementForm.reset({
            supplierPartnerPublicId: detail.supplierPartnerPublicId,
            startDate: detail.startDate ?? '',
            endDate: detail.endDate ?? '',
            description: detail.description ?? '',
            paymentTerms: detail.paymentTerms ?? '',
            contractValue: detail.contractValue,
            retentionPercentage: detail.retentionPercentage,
          });
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected closeDrawer(): void {
    this.showDrawer.set(false);
    this.editingId.set(null);
    clearFormValidationReveal(this.showAgreementFieldErrors);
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
    const payload = {
      supplierPartnerPublicId: raw.supplierPartnerPublicId ?? '',
      contractValue: Number(raw.contractValue),
      retentionPercentage: raw.retentionPercentage ?? 10,
      startDate: raw.startDate?.trim() || null,
      endDate: raw.endDate?.trim() || null,
      paymentTerms: raw.paymentTerms?.trim() || null,
      description: raw.description?.trim() || null,
    };
    const editId = this.editingId();
    this.saving.set(true);
    const req$ = editId
      ? this.api.update(projectPublicId, editId, payload)
      : this.api.create(projectPublicId, payload);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        clearFormValidationReveal(this.showAgreementFieldErrors);
        this.actionError.set(null);
        this.closeDrawer();
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.actionError.set(resolveProjectWorkspaceError(err, this.i18n));
      },
    });
  }

  protected deleteAgreement(id: string): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.api
      .delete(projectPublicId, id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actionError.set(null);
          this.closeMenu();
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
          this.loadSummaryAndAgreements();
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
          this.closeMenu();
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
          this.loadSummaryAndAgreements();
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
          this.loadSummaryAndAgreements();
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected exportCsv(): void {
    const headers = [
      this.i18n.translate('projectWorkspace.colSupplier'),
      this.i18n.translate('projectWorkspace.fieldScopeDescription'),
      this.i18n.translate('projectManagement.contractValue'),
      this.i18n.translate('projectWorkspace.colStatus'),
      this.i18n.translate('projectWorkspace.colDate'),
    ];
    const lines = this.filtered().map((row) =>
      [
        this.rowSupplierLabel(row),
        row.description ?? '',
        String(row.contractValue),
        this.statusLabel(row.status),
        row.createdAt ?? '',
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = '\uFEFF' + [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'subcontract-agreements.csv';
    link.click();
    URL.revokeObjectURL(url);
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
      summary: this.api.summary(projectPublicId),
      valuations: this.valuationsApi.list(projectPublicId),
      suppliers: this.loadSuppliers(),
      products: this.productsApi.lookup(),
      units: this.unitsApi.lookup(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ project, agreements, summary, valuations, suppliers, products, units }) => {
          this.rows.set(agreements);
          this.summary.set(summary);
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

  private loadSummaryAndAgreements(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    forkJoin({
      agreements: this.api.list(projectPublicId),
      summary: this.api.summary(projectPublicId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ agreements, summary }) => {
          this.rows.set(agreements);
          this.summary.set(summary);
        },
        error: (err) => this.actionError.set(resolveProjectWorkspaceError(err, this.i18n)),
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
