import { ToastService } from '../../../../../core/ui/toast.service';
import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { createToastErrorSignal } from '../../../../../core/ui/transient-message.util';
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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppDateInputComponent } from '../../../../../core/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { startWith } from 'rxjs/operators';
import { AuthService } from '../../../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../../../core/forms/form-field-footer.component';
import {
  clearFormValidationReveal,
  revealFormValidationErrors,
} from '../../../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../../core/i18n/translate.pipe';
import type { ProductLookupItem } from '../../../../../core/models/product.model';
import type { ProjectProgressClaimListItemDto } from '../../../../../core/models/project.model';
import {
  ProjectDocumentWorkflowStatus,
  ProjectProgressClaimBillingMethod,
} from '../../../../../core/models/project.model';
import type { UnitLookupItem } from '../../../../../core/models/unit.model';
import { ProductsService } from '../../../../../core/products/products.service';
import { ProjectProgressClaimsService } from '../../../../../core/projects/project-progress-claims.service';
import { PROJECT_PROGRESS_CLAIM_PERMISSIONS, authHasProjectPermission } from '../../../../../core/projects/project-permissions';
import { UnitsService } from '../../../../../core/units/units.service';
import {
  projectDocumentWorkflowStatusLabel,
  projectProgressClaimBillingMethodLabel,
  resolveProjectWorkspaceError,
} from '../../../project.util';
import { resolveSalesInvoiceError } from '../../../../../core/sales/sales-invoice-error.util';
import { bilingualName, workspaceProjectPublicId } from '../../project-workspace-tab.util';
import {
  PROJECT_WORKSPACE_FIELD_ERRORS,
  positiveAmountValidator,
  requiredNonEmptyGuidValidator,
} from '../../project-workspace-form.util';
import { ChartThemeService } from '../../../../../core/dashboard/luminous/chart-theme.service';
import { StyleVariantService } from '../../../../../core/theme/style-variant.service';

type ChartJsModule = typeof import('chart.js');
type ChartInstance = InstanceType<ChartJsModule['Chart']>;

@Component({
  selector: 'app-project-billing-tab',
  imports: [TranslatePipe, DecimalPipe, ReactiveFormsModule, FormFieldFooterComponent,
    AppDateInputComponent,
  ],
  templateUrl: './project-billing-tab.component.html',
  styleUrl: './project-billing-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectBillingTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProjectProgressClaimsService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly injector = inject(Injector);
  private readonly chartTheme = inject(ChartThemeService);
  private readonly styleVariant = inject(StyleVariantService);

  private readonly earningsChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('earningsChartCanvas');
  private readonly paymentChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('paymentChartCanvas');
  private earningsChart: ChartInstance | null = null;
  private paymentChart: ChartInstance | null = null;
  private chartJs: ChartJsModule | null = null;

  protected readonly fieldErrors = PROJECT_WORKSPACE_FIELD_ERRORS;
  protected readonly loading = signal(true);
  protected readonly rows = signal<ProjectProgressClaimListItemDto[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly selectedClaimId = signal<string | null>(null);
  protected readonly showModal = signal(false);
  protected readonly showPostModal = signal(false);
  protected readonly showCreateFieldErrors = signal(false);
  protected readonly showPostFieldErrors = signal(false);
  protected postClaimId = '';

  protected readonly createForm = this.fb.nonNullable.group({
    billingMethod: [ProjectProgressClaimBillingMethod.Percentage, Validators.required],
    claimDate: [new Date().toISOString().slice(0, 10), Validators.required],
    claimAmount: [0, positiveAmountValidator()],
  });

  protected readonly postForm = this.fb.nonNullable.group({
    serviceProductPublicId: ['', requiredNonEmptyGuidValidator()],
    unitPublicId: ['', requiredNonEmptyGuidValidator()],
    retentionAmount: [0, [Validators.required, Validators.min(0)]],
    invoiceDate: [new Date().toISOString().slice(0, 10), Validators.required],
    dueDate: [new Date().toISOString().slice(0, 10), Validators.required],
  });

  protected readonly invoiceDateValue = toSignal(
    this.postForm.controls.invoiceDate.valueChanges.pipe(startWith(this.postForm.controls.invoiceDate.value)),
    { initialValue: this.postForm.controls.invoiceDate.value },
  );

  protected readonly billingMethods = [
    ProjectProgressClaimBillingMethod.Milestone,
    ProjectProgressClaimBillingMethod.Percentage,
    ProjectProgressClaimBillingMethod.TimeAndMaterial,
    ProjectProgressClaimBillingMethod.FixedPrice,
  ];

  protected readonly selectedClaim = computed(() => {
    const id = this.selectedClaimId();
    if (!id) {
      return this.rows()[0] ?? null;
    }
    return this.rows().find((r) => r.publicId === id) ?? null;
  });

  protected readonly paymentBreakdown = computed(() => {
    const today = new Date().toISOString().slice(0, 10);
    let paid = 0;
    let pending = 0;
    let overdue = 0;
    for (const row of this.rows()) {
      if (
        row.status === ProjectDocumentWorkflowStatus.Posted ||
        row.status === ProjectDocumentWorkflowStatus.Closed
      ) {
        paid += row.claimAmount;
      } else if (row.status === ProjectDocumentWorkflowStatus.Cancelled) {
        continue;
      } else if (row.claimDate < today) {
        overdue += row.claimAmount;
      } else {
        pending += row.claimAmount;
      }
    }
    return { paid, pending, overdue };
  });

  protected readonly upcomingClaims = computed(() =>
    [...this.rows()]
      .filter(
        (row) =>
          row.status !== ProjectDocumentWorkflowStatus.Posted &&
          row.status !== ProjectDocumentWorkflowStatus.Cancelled &&
          row.status !== ProjectDocumentWorkflowStatus.Closed,
      )
      .sort((a, b) => a.claimDate.localeCompare(b.claimDate))
      .slice(0, 6),
  );

  protected readonly earningsByPeriod = computed(() => {
    const map = new Map<string, number>();
    for (const row of this.rows()) {
      const key = row.claimDate.slice(0, 7);
      map.set(key, (map.get(key) ?? 0) + row.claimAmount);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.earningsChart?.destroy();
      this.paymentChart?.destroy();
    });

    effect(() => {
      this.styleVariant.variant();
      this.i18n.lang();
      if (this.rows().length > 0) {
        this.scheduleCharts();
      }
    });

    this.load();
  }

  protected statusLabel(s: number): string {
    return projectDocumentWorkflowStatusLabel(s as never, this.i18n);
  }

  protected billingMethodLabel(method: number): string {
    return projectProgressClaimBillingMethodLabel(method as never, this.i18n);
  }

  protected lookupLabel(nameAr: string, nameEn: string, code?: string): string {
    const name = bilingualName(this.i18n.lang(), nameAr, nameEn);
    return code ? `${code} — ${name}` : name;
  }

  protected selectClaim(id: string): void {
    this.selectedClaimId.set(id);
  }

  protected statusBadgeClass(s: number): string {
    switch (s) {
      case ProjectDocumentWorkflowStatus.Posted:
      case ProjectDocumentWorkflowStatus.Closed:
        return 'pws-badge--success';
      case ProjectDocumentWorkflowStatus.PendingApproval:
      case ProjectDocumentWorkflowStatus.UnderDelivery:
        return 'pws-badge--warning';
      case ProjectDocumentWorkflowStatus.Cancelled:
        return 'pws-badge--danger';
      default:
        return 'pws-badge--muted';
    }
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_PROGRESS_CLAIM_PERMISSIONS.edit);
  }

  protected canApprove(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_PROGRESS_CLAIM_PERMISSIONS.approve);
  }

  protected openCreate(): void {
    clearFormValidationReveal(this.showCreateFieldErrors);
    this.createForm.reset({
      billingMethod: ProjectProgressClaimBillingMethod.Percentage,
      claimDate: new Date().toISOString().slice(0, 10),
      claimAmount: 0,
    });
    this.showModal.set(true);
  }

  protected save(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    if (this.createForm.invalid) {
      revealFormValidationErrors(this.createForm, this.showCreateFieldErrors);
      return;
    }
    const raw = this.createForm.getRawValue();
    this.api
      .create(projectPublicId, {
        billingMethod: raw.billingMethod as never,
        claimDate: raw.claimDate,
        claimAmount: raw.claimAmount,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showCreateFieldErrors);
          this.showModal.set(false);
          this.load();
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected submit(id: string): void {
    this.run((pid) => this.api.submit(pid, id));
  }

  protected approve(id: string): void {
    this.run((pid) => this.api.approve(pid, id));
  }

  protected reject(id: string): void {
    this.run((pid) => this.api.reject(pid, id));
  }

  protected openPost(id: string): void {
    this.postClaimId = id;
    clearFormValidationReveal(this.showPostFieldErrors);
    const today = new Date().toISOString().slice(0, 10);
    this.postForm.reset({
      serviceProductPublicId: this.products()[0]?.publicId ?? '',
      unitPublicId: this.units()[0]?.publicId ?? '',
      retentionAmount: 0,
      invoiceDate: today,
      dueDate: today,
    });
    this.showPostModal.set(true);
  }

  protected post(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId || !this.postClaimId) {
      return;
    }
    if (this.postForm.invalid) {
      revealFormValidationErrors(this.postForm, this.showPostFieldErrors);
      return;
    }
    const raw = this.postForm.getRawValue();
    this.api
      .post(projectPublicId, this.postClaimId, {
        serviceProductPublicId: raw.serviceProductPublicId,
        unitPublicId: raw.unitPublicId,
        retentionAmount: raw.retentionAmount,
        invoiceDate: raw.invoiceDate,
        dueDate: raw.dueDate,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showPostFieldErrors);
          this.showPostModal.set(false);
          this.load();
        },
        error: (err) =>
          this.error.set(resolveSalesInvoiceError(err, this.i18n, 'projectWorkspace.errorGeneric')),
      });
  }

  private run(fn: (pid: string) => ReturnType<ProjectProgressClaimsService['submit']>): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    fn(projectPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load(), error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)) });
  }

  protected load(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.loading.set(true);
    forkJoin({
      claims: this.api.list(projectPublicId),
      products: this.productsApi.lookup(),
      units: this.unitsApi.lookup(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ claims, products, units }) => {
          this.rows.set(claims);
          this.products.set(products);
          this.units.set(units);
          if (!this.selectedClaimId() && claims[0]) {
            this.selectedClaimId.set(claims[0].publicId);
          }
          this.loading.set(false);
          this.scheduleCharts();
        },
        error: (err) => {
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  private scheduleCharts(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    afterNextRender(() => void this.renderCharts(), { injector: this.injector });
  }

  private async renderCharts(): Promise<void> {
    if (!this.chartJs) {
      const chartModule = await import('chart.js');
      chartModule.Chart.register(...chartModule.registerables);
      this.chartJs = chartModule;
    }

    const Chart = this.chartJs.Chart;
    const earningsCanvas = this.earningsChartCanvas()?.nativeElement;
    const paymentCanvas = this.paymentChartCanvas()?.nativeElement;
    const earnings = this.earningsByPeriod();
    const breakdown = this.paymentBreakdown();

    if (earningsCanvas && earnings.length > 0) {
      this.earningsChart?.destroy();
      this.earningsChart = new Chart(earningsCanvas, {
        type: 'bar',
        data: {
          labels: earnings.map(([period]) => period),
          datasets: [
            this.chartTheme.barDataset(
              earnings.map(([, amount]) => amount),
              0,
              this.i18n.translate('projectWorkspace.billingEarningsChart'),
            ),
          ],
        },
        options: this.chartTheme.barOptions(),
      });
    }

    if (paymentCanvas) {
      this.paymentChart?.destroy();
      this.paymentChart = new Chart(paymentCanvas, {
        type: 'doughnut',
        data: {
          labels: [
            this.i18n.translate('projectWorkspace.paymentPaid'),
            this.i18n.translate('projectWorkspace.paymentPending'),
            this.i18n.translate('projectWorkspace.paymentOverdue'),
          ],
          datasets: [
            this.chartTheme.doughnutDataset([breakdown.paid, breakdown.pending, breakdown.overdue]),
          ],
        },
        options: this.chartTheme.doughnutOptions({ plugins: { legend: { display: false } } }),
      });
    }
  }

  protected readonly ClaimStatus = ProjectDocumentWorkflowStatus;
}
