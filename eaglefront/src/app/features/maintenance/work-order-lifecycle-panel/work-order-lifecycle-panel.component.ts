import { ToastService } from '../../../core/ui/toast.service';
import { CurrencyAmountPipe, DecimalFormatPipe } from '../../../core/currency';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  input,
  output,
  inject,
  signal,
  computed,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import {
  DocumentAttachmentsSectionComponent,
  type DocumentAttachmentItem,
} from '../../../core/document-attachment/document-attachments-section.component';
import { EmployeesService } from '../../../core/hr/employees.service';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  MaintenanceApprovalDecision,
  MaintenanceAttachmentType,
  MaintenanceTestingResult,
  MaintenanceWorkOrderStatus,
  type MaintenanceWorkOrderDetailDto,
} from '../../../core/maintenance/maintenance-work-order.model';
import {
  authHasMaintenanceWorkOrderApprovePermission,
  authHasMaintenanceWorkOrderEditPermission,
} from '../../../core/maintenance/maintenance-work-order-permissions';
import { MaintenanceWorkOrdersService } from '../../../core/maintenance/maintenance-work-orders.service';
import { resolveMaintenanceWorkOrderError } from '../work-orders/work-order-error.util';
import { formatWorkOrderDate, workOrderStatusLabel } from '../work-orders/work-order.util';

type LifecycleTab =
  | 'inspection'
  | 'quotation'
  | 'approval'
  | 'technician'
  | 'labor'
  | 'repair'
  | 'testing'
  | 'delivery'
  | 'warranty'
  | 'comments'
  | 'attachments'
  | 'history';

@Component({
  selector: 'app-work-order-lifecycle-panel',
  imports: [TranslatePipe, ReactiveFormsModule, DocumentAttachmentsSectionComponent,
    DecimalFormatPipe,
    CurrencyAmountPipe,
  ],
  templateUrl: './work-order-lifecycle-panel.component.html',
  styleUrls: ['./work-order-lifecycle-panel.component.scss', '../work-orders/_maintenance-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkOrderLifecyclePanelComponent {
  readonly workOrder = input.required<MaintenanceWorkOrderDetailDto>();
  readonly refreshed = output<void>();

  protected readonly i18n = inject(I18nService);
  private readonly api = inject(MaintenanceWorkOrdersService);
  private readonly auth = inject(AuthService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly activeTab = signal<LifecycleTab>('inspection');
  protected readonly stagesExpanded = signal(false);
  protected readonly submitting = signal(false);
  private readonly toast = inject(ToastService);
  protected readonly timeline = signal<{ history: unknown[]; statusHistory: unknown[] } | null>(null);
  protected readonly attachments = signal<DocumentAttachmentItem[]>([]);
  protected readonly attachmentUploadBusy = signal(false);
  protected readonly technicians = signal<EmployeeLookupItemDto[]>([]);
  protected readonly selectedTechnicianPublicId = signal('');

  protected readonly attachmentItems = computed<DocumentAttachmentItem[]>(() =>
    this.attachments().map((a) => ({
      publicId: a.publicId,
      fileName: a.fileName,
      fileSize: a.fileSize,
      uploadedAt: a.uploadedAt,
    })),
  );

  protected readonly inspectionForm = this.fb.group({
    findings: ['', Validators.required],
    diagnosis: [''],
  });

  protected readonly quotationForm = this.fb.group({
    laborAmount: [0, Validators.min(0)],
    partsAmount: [0, Validators.min(0)],
    taxAmount: [0, Validators.min(0)],
    discountAmount: [0, Validators.min(0)],
    notes: [''],
  });

  protected readonly laborForm = this.fb.group({
    description: ['', Validators.required],
    hours: [1, [Validators.required, Validators.min(0.01)]],
    rate: [0, Validators.min(0)],
  });

  protected readonly commentForm = this.fb.group({
    comment: ['', Validators.required],
  });

  protected readonly technicianEmployeePublicId = signal('');
  protected readonly testingNotes = signal('');
  protected readonly deliveryReceivedBy = signal('');
  protected readonly attachmentType = signal(MaintenanceAttachmentType.General);

  protected hasEdit(): boolean {
    return authHasMaintenanceWorkOrderEditPermission(this.auth);
  }

  protected hasApprove(): boolean {
    return authHasMaintenanceWorkOrderApprovePermission(this.auth);
  }

  protected toggleStages(): void {
    this.stagesExpanded.update((v) => !v);
  }

  protected setTab(tab: LifecycleTab): void {
    this.stagesExpanded.set(true);
    this.activeTab.set(tab);
    if (tab === 'history' && !this.timeline()) {
      this.api
        .getTimeline(this.workOrder().publicId)
        .pipe(
          catchError(() => of(null)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((t) => this.timeline.set(t));
    }
    if (tab === 'attachments' && this.attachments().length === 0) {
      this.loadAttachments();
    }
    if (tab === 'technician' && this.technicians().length === 0) {
      this.employeesApi
        .lookup(this.workOrder().branchPublicId)
        .pipe(
          catchError(() => of([] as EmployeeLookupItemDto[])),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((items) => this.technicians.set(items));
    }
  }

  protected technicianLabel(emp: EmployeeLookupItemDto): string {
    return this.i18n.lang() === 'en' ? emp.displayNameEn : emp.displayNameAr;
  }

  protected loadAttachments(): void {
    this.api
      .listAttachments(this.workOrder().publicId)
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) =>
        this.attachments.set(
          items.map((a) => ({
            publicId: a.publicId,
            fileName: a.fileName,
            fileSize: a.fileSize,
            uploadedAt: a.uploadedAt,
          })),
        ),
      );
  }

  protected onAttachmentUpload(file: File): void {
    if (!this.hasEdit()) return;
    this.attachmentUploadBusy.set(true);
    this.api
      .uploadAttachment(this.workOrder().publicId, file, this.attachmentType(), null)
      .pipe(
        catchError((err) => {
          this.toast.error(resolveMaintenanceWorkOrderError(err, this.i18n));
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.attachmentUploadBusy.set(false);
        this.loadAttachments();
        this.refreshed.emit();
      });
  }

  protected onAttachmentDelete(publicId: string): void {
    if (!this.hasEdit()) return;
    this.api
      .deleteAttachment(this.workOrder().publicId, publicId)
      .pipe(
        catchError((err) => {
          this.toast.error(resolveMaintenanceWorkOrderError(err, this.i18n));
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.loadAttachments();
        this.refreshed.emit();
      });
  }

  protected statusLabel(status: number): string {
    return workOrderStatusLabel(this.i18n, status as never);
  }

  protected formatDate(d?: string | null): string {
    return formatWorkOrderDate(this.i18n, d);
  }

  protected localizedName(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en : ar;
  }

  protected saveInspection(): void {
    if (this.inspectionForm.invalid) return;
    this.run(() =>
      this.api.recordInspection(
        this.workOrder().publicId,
        this.inspectionForm.value.findings!,
        this.inspectionForm.value.diagnosis,
      ),
    );
  }

  protected submitQuotation(): void {
    if (this.quotationForm.invalid) return;
    const v = this.quotationForm.getRawValue();
    this.run(() =>
      this.api.submitQuotation(this.workOrder().publicId, {
        laborAmount: v.laborAmount ?? 0,
        partsAmount: v.partsAmount ?? 0,
        taxAmount: v.taxAmount ?? 0,
        discountAmount: v.discountAmount ?? 0,
        notes: v.notes,
      }),
    );
  }

  protected requestApproval(): void {
    this.run(() => this.api.requestApproval(this.workOrder().publicId, null));
  }

  protected decideApproval(approved: boolean): void {
    const approval = this.workOrder().latestApproval;
    if (!approval) return;
    this.run(() =>
      this.api.decideApproval(
        this.workOrder().publicId,
        approval.publicId,
        approved ? MaintenanceApprovalDecision.Approved : MaintenanceApprovalDecision.Rejected,
        null,
      ),
    );
  }

  protected assignTechnician(): void {
    const id = this.selectedTechnicianPublicId().trim() || this.technicianEmployeePublicId().trim();
    if (!id) return;
    this.run(() => this.api.assignTechnician(this.workOrder().publicId, id, null));
  }

  protected addLabor(): void {
    if (this.laborForm.invalid) return;
    const v = this.laborForm.getRawValue();
    this.run(() =>
      this.api.addLabor(this.workOrder().publicId, v.description!, v.hours ?? 1, v.rate ?? 0),
    );
  }

  protected removeLabor(publicId: string): void {
    this.run(() => this.api.removeLabor(this.workOrder().publicId, publicId));
  }

  protected startRepair(): void {
    this.run(() => this.api.startRepair(this.workOrder().publicId));
  }

  protected pauseRepair(): void {
    this.run(() => this.api.pauseRepair(this.workOrder().publicId));
  }

  protected resumeRepair(): void {
    this.run(() => this.api.resumeRepair(this.workOrder().publicId));
  }

  protected recordTesting(passed: boolean): void {
    this.run(() =>
      this.api.recordTesting(
        this.workOrder().publicId,
        passed ? MaintenanceTestingResult.Passed : MaintenanceTestingResult.Failed,
        this.testingNotes(),
      ),
    );
  }

  protected recordDelivery(): void {
    this.run(() =>
      this.api.recordDelivery(this.workOrder().publicId, this.deliveryReceivedBy() || null, null),
    );
  }

  protected createWarranty(): void {
    const now = new Date();
    const expires = new Date(now);
    expires.setMonth(expires.getMonth() + 3);
    this.run(() =>
      this.api.createWarranty(
        this.workOrder().publicId,
        now.toISOString(),
        expires.toISOString(),
        null,
      ),
    );
  }

  protected addComment(): void {
    if (this.commentForm.invalid) return;
    this.run(() => this.api.addComment(this.workOrder().publicId, this.commentForm.value.comment!));
  }

  protected canShowRepairActions(): boolean {
    const s = this.workOrder().status;
    return (
      s === MaintenanceWorkOrderStatus.Assigned ||
      s === MaintenanceWorkOrderStatus.Approved ||
      s === MaintenanceWorkOrderStatus.InProgress ||
      s === MaintenanceWorkOrderStatus.Paused ||
      s === MaintenanceWorkOrderStatus.WaitingParts
    );
  }

  private run(action: () => import('rxjs').Observable<unknown>): void {
    if (!this.hasEdit()) return;
    this.submitting.set(true);
    action()
      .pipe(
        catchError((err) => {
          this.toast.error(resolveMaintenanceWorkOrderError(err, this.i18n));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.submitting.set(false);
        if (result !== null) {
          this.toast.success(this.i18n.translate('maintenanceLifecycle.saved'));
          this.refreshed.emit();
        }
      });
  }
}
