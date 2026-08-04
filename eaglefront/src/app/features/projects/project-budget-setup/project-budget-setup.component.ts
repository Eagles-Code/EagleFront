import { isPlatformBrowser } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
  effect,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type { PartnerLookupItem } from '../../../core/models/partner.model';
import { PartnerType } from '../../../core/models/partner.model';
import type {
  ProjectBudgetEquipmentLineDto,
  ProjectBudgetLaborLineDto,
  ProjectBudgetMaterialLineDto,
  ProjectBudgetSubcontractLineDto,
  ProjectDetailDto,
  ProjectDetailedBudgetDto,
  ProjectListItemDto,
} from '../../../core/models/project.model';
import { ProjectDetailedBudgetStatus } from '../../../core/models/project.model';
import { PartnersService } from '../../../core/partners/partners.service';
import { ProjectDetailedBudgetService } from '../../../core/projects/project-detailed-budget.service';
import {
  PROJECT_BUDGET_LINE_PERMISSIONS,
  authHasProjectPermission,
} from '../../../core/projects/project-permissions';
import { ProjectsService } from '../../../core/projects/projects.service';
import { ToastService } from '../../../core/ui/toast.service';
import { projectDisplayName, resolveProjectWorkspaceError } from '../project.util';
import { bilingualName, workspaceProjectPublicId } from '../project-workspace/project-workspace-tab.util';
import { ChartThemeService } from '../../../core/dashboard/luminous/chart-theme.service';
import { StyleVariantService } from '../../../core/theme/style-variant.service';

type ChartJsModule = typeof import('chart.js');
type ChartInstance = InstanceType<ChartJsModule['Chart']>;

function newLocalId(): string {
  return `local-${crypto.randomUUID()}`;
}

function computeLaborTotal(line: Pick<ProjectBudgetLaborLineDto, 'headCount' | 'durationDays' | 'dailyCost'>): number {
  return line.headCount * line.durationDays * line.dailyCost;
}

function computeMaterialTotal(line: Pick<ProjectBudgetMaterialLineDto, 'quantity' | 'unitPrice'>): number {
  return line.quantity * line.unitPrice;
}

function computeEquipmentTotal(line: Pick<ProjectBudgetEquipmentLineDto, 'rentalDays' | 'dailyRate'>): number {
  return line.rentalDays * line.dailyRate;
}

interface LaborRow extends ProjectBudgetLaborLineDto {
  localId: string;
}

interface MaterialRow extends ProjectBudgetMaterialLineDto {
  localId: string;
}

interface SubcontractRow extends ProjectBudgetSubcontractLineDto {
  localId: string;
}

interface EquipmentRow extends ProjectBudgetEquipmentLineDto {
  localId: string;
}

@Component({
  selector: 'app-project-budget-setup',
  imports: [TranslatePipe, FormsModule],
  templateUrl: './project-budget-setup.component.html',
  styleUrl: './project-budget-setup.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectBudgetSetupComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly budgetApi = inject(ProjectDetailedBudgetService);
  private readonly projectsApi = inject(ProjectsService);
  private readonly partnersApi = inject(PartnersService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly injector = inject(Injector);
  private readonly chartTheme = inject(ChartThemeService);
  private readonly styleVariant = inject(StyleVariantService);

  private readonly barChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('barChartCanvas');
  private barChart: ChartInstance | null = null;
  private chartJs: ChartJsModule | null = null;

  protected readonly loading = signal(true);
  protected readonly projectsLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly approving = signal(false);
  protected readonly project = signal<ProjectDetailDto | null>(null);
  protected readonly status = signal<number>(ProjectDetailedBudgetStatus.Draft);
  protected readonly targetProfitPercent = signal(0);
  protected readonly contingencyPercent = signal(5);
  protected readonly recommendedContingencyPercent = signal(5);
  protected readonly expectedStartDate = signal('');
  protected readonly laborLines = signal<LaborRow[]>([]);
  protected readonly materialLines = signal<MaterialRow[]>([]);
  protected readonly subcontractLines = signal<SubcontractRow[]>([]);
  protected readonly equipmentLines = signal<EquipmentRow[]>([]);
  protected readonly projectOptions = signal<ProjectListItemDto[]>([]);
  protected readonly selectedProjectPickerId = signal('');
  protected readonly supplierOptions = signal<PartnerLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly projectPublicId = computed(() => workspaceProjectPublicId(this.route));
  protected readonly needsProjectPicker = computed(() => !this.projectPublicId());
  protected readonly isApproved = computed(() => this.status() === ProjectDetailedBudgetStatus.Approved);
  protected readonly currencyCode = computed(() => {
    const projectCurrencyId = this.project()?.currencyPublicId?.trim();
    if (projectCurrencyId) {
      const match = this.currencies().find((c) => c.publicId === projectCurrencyId);
      if (match?.code?.trim()) {
        return match.code.trim().toUpperCase();
      }
    }
    return this.currencyFormat.defaultCurrencyCode()?.trim().toUpperCase() ?? '';
  });
  protected readonly currencyPrefix = computed(() => this.currencyCode() || '—');
  protected readonly laborTotal = computed(() =>
    this.laborLines().reduce((sum, line) => sum + computeLaborTotal(line), 0),
  );
  protected readonly materialsTotal = computed(() =>
    this.materialLines().reduce((sum, line) => sum + computeMaterialTotal(line), 0),
  );
  protected readonly subcontractTotal = computed(() =>
    this.subcontractLines().reduce((sum, line) => sum + line.contractValue, 0),
  );
  protected readonly equipmentTotal = computed(() =>
    this.equipmentLines().reduce((sum, line) => sum + computeEquipmentTotal(line), 0),
  );
  protected readonly totalEstimated = computed(
    () => this.laborTotal() + this.materialsTotal() + this.subcontractTotal() + this.equipmentTotal(),
  );
  protected readonly finalAmount = computed(
    () => this.totalEstimated() * (1 + this.contingencyPercent() / 100),
  );
  protected readonly projectTitle = computed(() => {
    const p = this.project();
    if (!p) {
      return '';
    }
    return bilingualName(this.lang(), p.nameAr, p.nameEn);
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.barChart?.destroy());

    effect(() => {
      this.styleVariant.variant();
      this.i18n.lang();
      if (this.totalEstimated() > 0) {
        this.scheduleChart();
      }
    });

    this.currencyLookup
      .getLookup()
      .pipe(
        catchError(() => of([] as CodeLookupItem[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.currencies.set(items));
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.projectPublicId()) {
        this.load();
      } else {
        this.loading.set(false);
        this.loadProjectOptions();
      }
    });
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_BUDGET_LINE_PERMISSIONS.edit) && !this.isApproved();
  }

  protected canApprove(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_BUDGET_LINE_PERMISSIONS.approve) && !this.isApproved();
  }

  protected projectOptionLabel(project: ProjectListItemDto): string {
    return projectDisplayName(project, this.lang());
  }

  protected partnerLabel(partner: PartnerLookupItem): string {
    return bilingualName(this.lang(), partner.nameAr, partner.nameEn);
  }

  protected formatMoney(value: number): string {
    const code = this.currencyCode() || null;
    return this.currencyFormat.format(value, code);
  }

  protected lineTotalLabor(line: LaborRow): number {
    return computeLaborTotal(line);
  }

  protected lineTotalMaterial(line: MaterialRow): number {
    return computeMaterialTotal(line);
  }

  protected lineTotalEquipment(line: EquipmentRow): number {
    return computeEquipmentTotal(line);
  }

  protected onProjectPickerChange(publicId: string): void {
    this.selectedProjectPickerId.set(publicId);
    if (publicId) {
      void this.router.navigate(['/app/projects/budget-setup', publicId]);
    }
  }

  protected addLaborLine(): void {
    this.laborLines.update((rows) => [
      ...rows,
      {
        localId: newLocalId(),
        publicId: null,
        description: '',
        headCount: 1,
        durationDays: 1,
        dailyCost: 0,
        totalAmount: 0,
        sortOrder: rows.length + 1,
      },
    ]);
  }

  protected addMaterialLine(): void {
    this.materialLines.update((rows) => [
      ...rows,
      {
        localId: newLocalId(),
        publicId: null,
        description: '',
        unit: '',
        quantity: 0,
        unitPrice: 0,
        totalAmount: 0,
        sortOrder: rows.length + 1,
      },
    ]);
  }

  protected addSubcontractLine(): void {
    this.subcontractLines.update((rows) => [
      ...rows,
      {
        localId: newLocalId(),
        publicId: null,
        serviceType: '',
        supplierPartnerPublicId: this.supplierOptions()[0]?.publicId ?? '',
        contractValue: 0,
        sortOrder: rows.length + 1,
      },
    ]);
  }

  protected addEquipmentLine(): void {
    this.equipmentLines.update((rows) => [
      ...rows,
      {
        localId: newLocalId(),
        publicId: null,
        description: '',
        rentalDays: 1,
        dailyRate: 0,
        totalAmount: 0,
        sortOrder: rows.length + 1,
      },
    ]);
  }

  protected removeLaborLine(localId: string): void {
    this.laborLines.update((rows) => rows.filter((r) => r.localId !== localId));
  }

  protected removeMaterialLine(localId: string): void {
    this.materialLines.update((rows) => rows.filter((r) => r.localId !== localId));
  }

  protected removeSubcontractLine(localId: string): void {
    this.subcontractLines.update((rows) => rows.filter((r) => r.localId !== localId));
  }

  protected removeEquipmentLine(localId: string): void {
    this.equipmentLines.update((rows) => rows.filter((r) => r.localId !== localId));
  }

  protected saveDraft(): void {
    const projectPublicId = this.projectPublicId();
    if (!projectPublicId || !this.canEdit()) {
      return;
    }
    this.saving.set(true);
    this.budgetApi
      .saveDraft(projectPublicId, this.buildPayload())
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (dto) => {
          this.applyDto(dto);
          this.toast.success(this.i18n.translate('projectBudgetSetup.savedDraft'));
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected approveBudget(): void {
    const projectPublicId = this.projectPublicId();
    if (!projectPublicId || !this.canApprove()) {
      return;
    }
    if (!confirm(this.i18n.translate('projectBudgetSetup.confirmApprove'))) {
      return;
    }
    this.approving.set(true);
    this.budgetApi
      .saveDraft(projectPublicId, this.buildPayload())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.budgetApi
            .approve(projectPublicId)
            .pipe(
              finalize(() => this.approving.set(false)),
              takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
              next: (dto) => {
                this.applyDto(dto);
                this.toast.success(this.i18n.translate('projectBudgetSetup.approved'));
              },
              error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
            });
        },
        error: (err) => {
          this.approving.set(false);
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
        },
      });
  }

  private buildPayload() {
    return {
      targetProfitPercent: this.targetProfitPercent(),
      contingencyPercent: this.contingencyPercent(),
      expectedStartDate: this.expectedStartDate().trim() || null,
      laborLines: this.laborLines().map((line, index) => ({
        publicId: line.publicId,
        description: line.description,
        headCount: line.headCount,
        durationDays: line.durationDays,
        dailyCost: line.dailyCost,
        totalAmount: computeLaborTotal(line),
        sortOrder: index + 1,
      })),
      materialLines: this.materialLines().map((line, index) => ({
        publicId: line.publicId,
        description: line.description,
        unit: line.unit,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        totalAmount: computeMaterialTotal(line),
        sortOrder: index + 1,
      })),
      subcontractLines: this.subcontractLines().map((line, index) => ({
        publicId: line.publicId,
        serviceType: line.serviceType,
        supplierPartnerPublicId: line.supplierPartnerPublicId,
        contractValue: line.contractValue,
        sortOrder: index + 1,
      })),
      equipmentLines: this.equipmentLines().map((line, index) => ({
        publicId: line.publicId,
        description: line.description,
        rentalDays: line.rentalDays,
        dailyRate: line.dailyRate,
        totalAmount: computeEquipmentTotal(line),
        sortOrder: index + 1,
      })),
    };
  }

  private load(): void {
    const projectPublicId = this.projectPublicId();
    if (!projectPublicId) {
      return;
    }
    this.loading.set(true);
    forkJoin({
      project: this.projectsApi.getByPublicId(projectPublicId),
      budget: this.budgetApi.get(projectPublicId),
      suppliers: this.partnersApi.lookupParents({ partnerType: PartnerType.Supplier, includeInactive: false }).pipe(
        catchError(() => of([] as PartnerLookupItem[])),
      ),
      bothPartners: this.partnersApi.lookupParents({ partnerType: PartnerType.Both, includeInactive: false }).pipe(
        catchError(() => of([] as PartnerLookupItem[])),
      ),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ project, budget, suppliers, bothPartners }) => {
          this.project.set(project);
          const seen = new Set<string>();
          this.supplierOptions.set(
            [...suppliers, ...bothPartners].filter((partner) => {
              if (seen.has(partner.publicId)) {
                return false;
              }
              seen.add(partner.publicId);
              return true;
            }),
          );
          this.applyDto(budget);
          if (!budget.expectedStartDate && project.plannedStartDate) {
            this.expectedStartDate.set(project.plannedStartDate);
          }
          this.scheduleChart();
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  private applyDto(dto: ProjectDetailedBudgetDto): void {
    this.status.set(dto.status);
    this.targetProfitPercent.set(dto.targetProfitPercent);
    this.contingencyPercent.set(dto.contingencyPercent);
    this.recommendedContingencyPercent.set(dto.recommendedContingencyPercent);
    this.expectedStartDate.set(dto.expectedStartDate ?? '');
    this.laborLines.set(
      dto.laborLines.map((line) => ({
        ...line,
        localId: line.publicId ?? newLocalId(),
      })),
    );
    this.materialLines.set(
      dto.materialLines.map((line) => ({
        ...line,
        localId: line.publicId ?? newLocalId(),
      })),
    );
    this.subcontractLines.set(
      dto.subcontractLines.map((line) => ({
        ...line,
        localId: line.publicId ?? newLocalId(),
      })),
    );
    this.equipmentLines.set(
      dto.equipmentLines.map((line) => ({
        ...line,
        localId: line.publicId ?? newLocalId(),
      })),
    );
    this.scheduleChart();
  }

  private loadProjectOptions(): void {
    this.projectsLoading.set(true);
    this.projectsApi
      .listPaged({ pageNumber: 1, pageSize: 100 })
      .pipe(
        finalize(() => this.projectsLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => this.projectOptions.set(result.items),
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  private scheduleChart(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    afterNextRender(() => void this.renderBarChart(), { injector: this.injector });
  }

  private async ensureChartJs(): Promise<ChartJsModule> {
    if (!this.chartJs) {
      const chartModule = await import('chart.js');
      chartModule.Chart.register(...chartModule.registerables);
      this.chartJs = chartModule;
    }
    return this.chartJs;
  }

  private async renderBarChart(): Promise<void> {
    const canvas = this.barChartCanvas()?.nativeElement;
    if (!canvas || this.totalEstimated() <= 0) {
      return;
    }
    const chartModule = await this.ensureChartJs();
    const Chart = chartModule.Chart;
    this.barChart?.destroy();
    this.barChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: [
          this.i18n.translate('projectBudgetSetup.categoryMaterials'),
          this.i18n.translate('projectBudgetSetup.categoryLabor'),
          this.i18n.translate('projectBudgetSetup.categorySubcontract'),
          this.i18n.translate('projectBudgetSetup.categoryEquipment'),
        ],
        datasets: [
          {
            data: [this.materialsTotal(), this.laborTotal(), this.subcontractTotal(), this.equipmentTotal()],
            backgroundColor: this.chartTheme.palette(4),
            borderRadius: 6,
          },
        ],
      },
      options: this.chartTheme.barOptions({ plugins: { legend: { display: false } } }),
    });
  }
}
