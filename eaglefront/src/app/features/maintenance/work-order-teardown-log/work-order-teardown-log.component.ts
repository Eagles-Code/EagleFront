import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { CurrencyAmountPipe } from '../../../core/currency';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import type { DocumentAttachmentItem } from '../../../core/document-attachment/document-attachments-section.component';
import { DocumentAttachmentsSectionComponent } from '../../../core/document-attachment/document-attachments-section.component';
import { InventorySerialsService } from '../../../core/inventory/inventory-serials.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  MaintenanceAttachmentType,
  type MaintenanceWorkOrderTeardownLogDto,
  type MaintenanceWorkOrderTeardownLogLineDto,
} from '../../../core/maintenance/maintenance-work-order.model';
import {
  authHasMaintenanceWorkOrderEditPermission,
  authHasMaintenanceWorkOrderPrintPermission,
  authHasMaintenanceWorkOrderViewPermission,
} from '../../../core/maintenance/maintenance-work-order-permissions';
import { MaintenanceWorkOrdersService } from '../../../core/maintenance/maintenance-work-orders.service';
import {
  TeardownOrderReason,
  TeardownOrderStatus,
  TeardownPartCondition,
  type TeardownOrderStatusValue,
  type TeardownPartConditionValue,
} from '../../../core/mro/teardown-order.model';
import {
  authHasTeardownOrderApprovePermission,
  authHasTeardownOrderCreatePermission,
  authHasTeardownOrderEditPermission,
} from '../../../core/mro/teardown-order-permissions';
import { resolveTeardownOrderError } from '../../../core/mro/teardown-order-error.util';
import { TeardownOrdersService } from '../../../core/mro/teardown-orders.service';
import { PrintExportFacade } from '../../../core/print-export/services/print-export-facade.service';
import { resolveMaintenanceWorkOrderError } from '../work-orders/work-order-error.util';
import {
  formatWorkOrderDate,
  workOrderStatusBadgeClass,
  workOrderStatusLabel,
} from '../work-orders/work-order.util';
import {
  TEARDOWN_PART_CONDITION_OPTIONS,
  buildMaintenanceWorkOrderTeardownLogPrintDocument,
  exportTeardownLogCsv,
  formatElapsedDuration,
  teardownPartConditionBadgeClass,
  teardownPartConditionLabel,
} from './work-order-teardown-log.util';
import { teardownOrderCanClose, teardownOrderStatusBadgeClass, teardownOrderStatusLabel } from '../../mro/teardown-order.util';

type TabKey = 'fault' | 'teardown' | 'parts' | 'photos';

@Component({
  selector: 'app-work-order-teardown-log',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, DecimalPipe, DocumentAttachmentsSectionComponent,
    AppPaginationNavComponent,
  
    CurrencyAmountPipe,
  ],
  templateUrl: './work-order-teardown-log.component.html',
  styleUrls: ['./work-order-teardown-log.component.scss', '../work-orders/_maintenance-badges.scss', '../../mro/_mro-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkOrderTeardownLogComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly api = inject(MaintenanceWorkOrdersService);
  private readonly teardownApi = inject(TeardownOrdersService);
  private readonly serialsApi = inject(InventorySerialsService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly TeardownPartCondition = TeardownPartCondition;
  protected readonly conditionOptions = TEARDOWN_PART_CONDITION_OPTIONS;
  protected readonly MaintenanceAttachmentType = MaintenanceAttachmentType;

  protected readonly loading = signal(true);
  protected readonly acting = signal(false);
  protected readonly creating = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly data = signal<MaintenanceWorkOrderTeardownLogDto | null>(null);
  protected readonly activeTab = signal<TabKey>('teardown');
  protected readonly search = signal('');
  protected readonly conditionFilter = signal<TeardownPartConditionValue | ''>('');
  protected readonly pageNumber = signal(1);
  protected readonly pageSize = 5;
  protected readonly editLine = signal<MaintenanceWorkOrderTeardownLogLineDto | null>(null);
  protected readonly noteDraft = signal('');
  protected readonly attachmentUploadBusy = signal(false);

  protected readonly editForm = this.fb.nonNullable.group({
    conditionAtTeardown: ['' as TeardownPartConditionValue | ''],
    storageLocationCode: [''],
    actionTakenNotes: [''],
  });

  protected readonly filteredLines = computed(() => {
    const d = this.data();
    if (!d) return [];
    const q = this.search().trim().toLowerCase();
    const cond = this.conditionFilter();
    return d.lines.filter((line) => {
      if (cond && line.conditionAtTeardown !== cond) return false;
      if (!q) return true;
      const name = this.localizedName(line.productNameAr, line.productNameEn).toLowerCase();
      return (
        line.productCode.toLowerCase().includes(q) ||
        name.includes(q) ||
        (line.removedSerialNumber ?? '').toLowerCase().includes(q) ||
        (line.actionTakenNotes ?? '').toLowerCase().includes(q) ||
        (line.storageLocationCode ?? '').toLowerCase().includes(q)
      );
    });
  });

  protected readonly pagedLines = computed(() => {
    const all = this.filteredLines();
    const start = (this.pageNumber() - 1) * this.pageSize;
    return all.slice(start, start + this.pageSize);
  });

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredLines().length / this.pageSize)),
  );

  protected readonly paginationLabel = computed(() => {
    const total = this.filteredLines().length;
    const page = this.pageNumber();
    if (!total) {
      return this.i18n.translate('maintenanceWorkOrderTeardownLog.pagination', { from: 0, to: 0, total: 0 });
    }
    const from = (page - 1) * this.pageSize + 1;
    const to = Math.min(page * this.pageSize, total);
    return this.i18n.translate('maintenanceWorkOrderTeardownLog.pagination', { from, to, total });
  });

  protected readonly attachmentItems = computed<DocumentAttachmentItem[]>(() => {
    const d = this.data();
    if (!d) return [];
    return d.attachments.map((a) => ({
      publicId: a.publicId,
      fileName: a.fileName,
      filePath: a.filePath,
      fileSize: a.fileSize,
      caption: a.caption,
      uploadedAt: a.uploadedAt,
    }));
  });

  protected hasViewPermission(): boolean {
    return authHasMaintenanceWorkOrderViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasMaintenanceWorkOrderEditPermission(this.auth);
  }

  protected hasTeardownEditPermission(): boolean {
    return authHasTeardownOrderEditPermission(this.auth);
  }

  protected hasPrintPermission(): boolean {
    return authHasMaintenanceWorkOrderPrintPermission(this.auth);
  }

  protected canCreateTeardown(): boolean {
    return authHasTeardownOrderCreatePermission(this.auth);
  }

  protected canCloseTeardown(): boolean {
    const d = this.data()?.teardownOrder;
    return Boolean(d && teardownOrderCanClose(d.status) && authHasTeardownOrderApprovePermission(this.auth));
  }

  protected canEditLine(): boolean {
    const d = this.data()?.teardownOrder;
    if (!d) return false;
    return (
      this.hasTeardownEditPermission() &&
      (d.status === TeardownOrderStatus.Confirmed || d.status === TeardownOrderStatus.PartiallyReinstalled)
    );
  }

  protected statusLabel(status: MaintenanceWorkOrderTeardownLogDto['status']): string {
    return workOrderStatusLabel(this.i18n, status);
  }

  protected statusClass(status: MaintenanceWorkOrderTeardownLogDto['status']): string {
    return workOrderStatusBadgeClass(status);
  }

  protected teardownStatusLabel(status: TeardownOrderStatusValue): string {
    return teardownOrderStatusLabel(this.i18n, status);
  }

  protected teardownStatusClass(status: TeardownOrderStatusValue): string {
    return teardownOrderStatusBadgeClass(status);
  }

  protected formatDate(dateLike?: string | null): string {
    return formatWorkOrderDate(this.i18n, dateLike);
  }

  protected localizedName(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en || ar : ar || en;
  }

  protected conditionLabel(c: TeardownPartConditionValue): string {
    return teardownPartConditionLabel(this.i18n, c);
  }

  protected conditionClass(c: TeardownPartConditionValue): string {
    return teardownPartConditionBadgeClass(c);
  }

  protected elapsedLabel(): string {
    const s = this.data()?.summary.elapsedSeconds ?? 0;
    return formatElapsedDuration(s);
  }

  protected setTab(tab: TabKey): void {
    this.activeTab.set(tab);
  }

  protected onSearch(raw: string): void {
    this.search.set(raw);
    this.pageNumber.set(1);
  }

  protected onConditionFilter(raw: string): void {
    this.conditionFilter.set(raw ? (Number(raw) as TeardownPartConditionValue) : '');
    this.pageNumber.set(1);
  }

  protected goPage(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.pageNumber.set(page);
  }

  protected printLog(): void {
    const d = this.data();
    if (!d) return;
    this.printExport.preview(buildMaintenanceWorkOrderTeardownLogPrintDocument(d, this.i18n), {
      fileName: `teardown-log-${d.documentNo}`,
      resourceCode: 'maintenance.work-order',
    });
  }

  protected exportCsv(): void {
    const d = this.data();
    if (!d) return;
    exportTeardownLogCsv(d, this.i18n);
  }

  protected openEdit(line: MaintenanceWorkOrderTeardownLogLineDto): void {
    this.editLine.set(line);
    this.editForm.reset({
      conditionAtTeardown: line.conditionAtTeardown ?? '',
      storageLocationCode: line.storageLocationCode ?? '',
      actionTakenNotes: line.actionTakenNotes ?? '',
    });
  }

  protected closeEdit(): void {
    this.editLine.set(null);
  }

  protected submitEdit(): void {
    const d = this.data();
    const line = this.editLine();
    if (!d || !line) return;
    const v = this.editForm.getRawValue();
    this.acting.set(true);
    this.api
      .patchTeardownLogLine(d.workOrderPublicId, line.publicId, {
        conditionAtTeardown: v.conditionAtTeardown ? Number(v.conditionAtTeardown) as TeardownPartConditionValue : null,
        storageLocationCode: v.storageLocationCode.trim() || null,
        actionTakenNotes: v.actionTakenNotes.trim() || null,
      })
      .pipe(
        switchMap(() => this.api.getTeardownLog(d.workOrderPublicId)),
        finalize(() => this.acting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (fresh) => {
          this.data.set(fresh);
          this.editLine.set(null);
          this.message.set(this.i18n.translate('maintenanceWorkOrderTeardownLog.editSuccess'));
        },
        error: (err) => this.error.set(resolveMaintenanceWorkOrderError(err, this.i18n)),
      });
  }

  protected closeTeardownOrder(): void {
    const d = this.data();
    const order = d?.teardownOrder;
    if (!d || !order || !this.canCloseTeardown()) return;
    if (!confirm(this.i18n.translate('maintenanceWorkOrderTeardownLog.closeConfirm'))) return;
    this.acting.set(true);
    this.teardownApi
      .close(order.publicId)
      .pipe(
        switchMap(() => this.api.getTeardownLog(d.workOrderPublicId)),
        finalize(() => this.acting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (fresh) => {
          this.data.set(fresh);
          this.message.set(this.i18n.translate('maintenanceWorkOrderTeardownLog.closeSuccess'));
        },
        error: (err) => this.error.set(resolveTeardownOrderError(err, this.i18n)),
      });
  }

  protected createTeardownOrder(): void {
    const d = this.data();
    if (!d || !this.canCreateTeardown()) return;
    this.creating.set(true);
    this.serialsApi
      .listPaged({
        pageNumber: 1,
        pageSize: 1,
        warehousePublicId: d.warehousePublicId,
        productPublicId: d.deviceProductPublicId,
        serialNo: d.serialNo,
      })
      .pipe(
        switchMap((page) => {
          const serial = page.items[0];
          if (!serial) {
            return of(null);
          }
          return this.teardownApi.createDraft({
            branchPublicId: d.branchPublicId,
            warehousePublicId: d.warehousePublicId,
            parentAssetSerialPublicId: serial.publicId,
            reason: TeardownOrderReason.MaintenanceRepair,
            linkedMaintenanceWorkOrderPublicId: d.workOrderPublicId,
          });
        }),
        switchMap((orderId) => {
          if (!orderId) {
            throw new Error('serial_not_found');
          }
          return this.api.getTeardownLog(d.workOrderPublicId);
        }),
        finalize(() => this.creating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (fresh) => {
          this.data.set(fresh);
          this.message.set(this.i18n.translate('maintenanceWorkOrderTeardownLog.createSuccess'));
        },
        error: (err) => {
          if (String(err?.message ?? err) === 'serial_not_found') {
            this.error.set(this.i18n.translate('maintenanceWorkOrderTeardownLog.serialNotFound'));
            return;
          }
          this.error.set(resolveTeardownOrderError(err, this.i18n));
        },
      });
  }

  protected saveNote(): void {
    const d = this.data();
    const text = this.noteDraft().trim();
    if (!d || !text || !this.hasEditPermission()) return;
    this.acting.set(true);
    this.api
      .addComment(d.workOrderPublicId, text)
      .pipe(
        switchMap(() => this.api.getTeardownLog(d.workOrderPublicId)),
        finalize(() => this.acting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (fresh) => {
          this.data.set(fresh);
          this.noteDraft.set('');
          this.message.set(this.i18n.translate('maintenanceWorkOrderTeardownLog.noteSuccess'));
        },
        error: (err) => this.error.set(resolveMaintenanceWorkOrderError(err, this.i18n)),
      });
  }

  protected onAttachmentUpload(file: File): void {
    const d = this.data();
    if (!d || !this.hasEditPermission()) return;
    this.attachmentUploadBusy.set(true);
    this.api
      .uploadAttachment(d.workOrderPublicId, file, MaintenanceAttachmentType.BeforePhoto, null)
      .pipe(
        switchMap(() => this.api.getTeardownLog(d.workOrderPublicId)),
        finalize(() => this.attachmentUploadBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (fresh) => this.data.set(fresh),
        error: (err) => this.error.set(resolveMaintenanceWorkOrderError(err, this.i18n)),
      });
  }

  protected onAttachmentDelete(publicId: string): void {
    const d = this.data();
    if (!d || !this.hasEditPermission()) return;
    this.api
      .deleteAttachment(d.workOrderPublicId, publicId)
      .pipe(
        switchMap(() => this.api.getTeardownLog(d.workOrderPublicId)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (fresh) => this.data.set(fresh),
        error: (err) => this.error.set(resolveMaintenanceWorkOrderError(err, this.i18n)),
      });
  }

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('maintenanceWorkOrderTeardownLog.noPermission'), 'work-order-teardown-log-perm-0');
      }
    });

    this.route.paramMap
      .pipe(
        map((p) => p.get('publicId') ?? ''),
        switchMap((publicId) => {
          if (!publicId) return of(null);
          this.loading.set(true);
          return this.api.getTeardownLog(publicId).pipe(catchError((err) => {
            this.error.set(resolveMaintenanceWorkOrderError(err, this.i18n));
            return of(null);
          }));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((row) => {
        this.data.set(row);
        this.loading.set(false);
      });
  }
}
