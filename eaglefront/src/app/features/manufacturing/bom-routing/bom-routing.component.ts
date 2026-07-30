import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { BomStatus } from '../../../core/manufacturing/bom.model';
import { RoutingOperationStatus, type RoutingOperationStatusValue } from '../../../core/manufacturing/bom.model';
import type { BomDetailDto, BomLinePayload, BomUpdatePayload } from '../../../core/manufacturing/bom.model';
import { resolveBomErrorKey } from '../../../core/manufacturing/bom-error.util';
import {
  authHasBomEditPermission,
  authHasBomViewPermission,
} from '../../../core/manufacturing/bom-permissions';
import { buildBomRoutingPrintDocument } from '../../../core/manufacturing/bom-routing-print.util';
import type { BomRoutingNoteDto, BomRoutingSummaryDto } from '../../../core/manufacturing/bom-routing.model';
import { BomRoutingNoteAccentKind } from '../../../core/manufacturing/bom-routing.model';
import {
  computeNextRoutingSequence,
  createDraftRoutingOperation,
  draftOperationsToPayload,
  mapDetailOperationsToDraft,
  validateDraftRoutingOperation,
  type DraftRoutingOperation,
} from '../../../core/manufacturing/bom-routing-operation.util';
import { BomsService } from '../../../core/manufacturing/boms.service';
import { PrintExportFacade } from '../../../core/print-export/services/print-export-facade.service';
import type { WorkCenterListItemDto } from '../../../core/manufacturing/work-center.model';
import { WorkCentersService } from '../../../core/manufacturing/work-centers.service';

@Component({
  selector: 'app-bom-routing',
  imports: [TranslatePipe, DecimalPipe],
  templateUrl: './bom-routing.component.html',
  styleUrl: './bom-routing.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BomRoutingComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly bomsApi = inject(BomsService);
  private readonly workCentersApi = inject(WorkCentersService);
  private readonly printExport = inject(PrintExportFacade);
  protected readonly i18n = inject(I18nService);

  protected readonly RoutingOperationStatus = RoutingOperationStatus;
  protected readonly BomRoutingNoteAccentKind = BomRoutingNoteAccentKind;
  protected readonly pageSize = 10;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly summary = signal<BomRoutingSummaryDto | null>(null);
  protected readonly bomDetail = signal<BomDetailDto | null>(null);
  protected readonly workCenters = signal<WorkCenterListItemDto[]>([]);
  protected readonly draftOperations = signal<DraftRoutingOperation[]>([]);
  protected readonly statusFilter = signal<string>('');
  protected readonly pageIndex = signal(0);
  protected readonly operationModalOpen = signal(false);
  protected readonly editingOperationId = signal<string | null>(null);
  protected readonly modalSequence = signal(10);
  protected readonly modalWorkCenterId = signal('');
  protected readonly modalNameAr = signal('');
  protected readonly modalNameEn = signal('');
  protected readonly modalSetup = signal(0);
  protected readonly modalRun = signal(0);
  protected readonly modalStatus = signal<RoutingOperationStatusValue>(RoutingOperationStatus.Active);
  protected readonly notesDraft = signal<BomRoutingNoteDto[]>([]);
  protected readonly notesEditing = signal(false);
  protected readonly diagramBlobUrl = signal<string | null>(null);
  protected readonly diagramPreviewOpen = signal(false);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId')?.trim() ?? '');

  protected readonly canEdit = computed(() => {
    const s = this.summary();
    return !!s && s.status === BomStatus.Draft && authHasBomEditPermission(this.auth);
  });

  protected readonly filteredOperations = computed(() => {
    const filter = this.statusFilter();
    const ops = this.draftOperations();
    if (!filter) {
      return ops;
    }
    const status = Number(filter);
    return ops.filter((op) => op.status === status);
  });

  protected readonly pageSlice = computed(() => {
    const total = this.filteredOperations().length;
    const totalPages = Math.max(1, Math.ceil(total / this.pageSize));
    const idx = Math.min(this.pageIndex(), totalPages - 1);
    const from = idx * this.pageSize;
    const rows = this.filteredOperations().slice(from, from + this.pageSize);
    return { idx, totalPages, total, from: total > 0 ? from + 1 : 0, to: from + rows.length, rows };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingRouting.noPermission'), 'bom-routing-perm-0');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadPage());
  }

  protected hasViewPermission(): boolean {
    return authHasBomViewPermission(this.auth);
  }

  protected refresh(): void {
    this.loadPage();
  }

  protected displayProcessName(op: DraftRoutingOperation): string {
    return this.i18n.lang() === 'en' ? op.nameEn : op.nameAr;
  }

  protected displayWorkCenter(op: DraftRoutingOperation): string {
    const s = this.summary();
    const fromSummary = s?.operations.find((row) => row.workCenterPublicId === op.workCenterPublicId);
    if (fromSummary) {
      const name = this.i18n.lang() === 'en' ? fromSummary.workCenterNameEn : fromSummary.workCenterNameAr;
      return `${fromSummary.workCenterCode} — ${name}`;
    }
    const wc = this.workCenters().find((row) => row.publicId === op.workCenterPublicId);
    if (!wc) {
      return op.workCenterPublicId;
    }
    const name = this.i18n.lang() === 'en' ? wc.nameEn : wc.nameAr;
    return `${wc.code} — ${name}`;
  }

  protected onStatusFilterChange(value: string): void {
    this.statusFilter.set(value);
    this.pageIndex.set(0);
  }

  protected goPage(index: number): void {
    this.pageIndex.set(Math.max(0, index));
  }

  protected openAddOperation(): void {
    if (!this.canEdit()) {
      return;
    }
    this.editingOperationId.set(null);
    this.modalSequence.set(computeNextRoutingSequence(this.draftOperations()));
    this.modalWorkCenterId.set('');
    this.modalNameAr.set('');
    this.modalNameEn.set('');
    this.modalSetup.set(0);
    this.modalRun.set(0);
    this.modalStatus.set(RoutingOperationStatus.Active);
    this.operationModalOpen.set(true);
  }

  protected openEditOperation(op: DraftRoutingOperation): void {
    if (!this.canEdit()) {
      return;
    }
    this.editingOperationId.set(op.id);
    this.modalSequence.set(op.sequenceNo);
    this.modalWorkCenterId.set(op.workCenterPublicId);
    this.modalNameAr.set(op.nameAr);
    this.modalNameEn.set(op.nameEn);
    this.modalSetup.set(op.setupTimeMinutes);
    this.modalRun.set(op.runTimeMinutesPerUnit);
    this.modalStatus.set(op.status);
    this.operationModalOpen.set(true);
  }

  protected closeOperationModal(): void {
    if (this.saving()) {
      return;
    }
    this.operationModalOpen.set(false);
    this.editingOperationId.set(null);
  }

  protected confirmOperationModal(): void {
    if (!this.canEdit()) {
      return;
    }
    const validationKey = validateDraftRoutingOperation({
      workCenterPublicId: this.modalWorkCenterId(),
      nameAr: this.modalNameAr(),
      nameEn: this.modalNameEn(),
    });
    if (validationKey) {
      this.error.set(this.i18n.translate(validationKey));
      return;
    }

    const draft = createDraftRoutingOperation({
      sequenceNo: Number(this.modalSequence()) || 10,
      workCenterPublicId: this.modalWorkCenterId(),
      nameAr: this.modalNameAr(),
      nameEn: this.modalNameEn(),
      setupTimeMinutes: this.modalSetup(),
      runTimeMinutesPerUnit: this.modalRun(),
      status: this.modalStatus(),
    });

    const editId = this.editingOperationId();
    if (editId) {
      this.draftOperations.update((rows) =>
        rows.map((row) => (row.id === editId ? { ...draft, id: editId } : row)),
      );
    } else {
      this.draftOperations.update((rows) => [...rows, draft]);
    }

    this.persistOperations();
  }

  protected removeOperation(op: DraftRoutingOperation): void {
    if (!this.canEdit()) {
      return;
    }
    this.draftOperations.update((rows) => rows.filter((row) => row.id !== op.id));
    this.persistOperations();
  }

  protected printRouting(): void {
    const s = this.summary();
    if (!s) {
      return;
    }
    this.printExport.preview(buildBomRoutingPrintDocument(s, this.i18n), {
      resourceCode: 'manufacturing.bom',
      fileName: `bom-routing-${s.bomCode.replace(/[^\w.-]+/g, '-')}`,
      documentKind: 'manufacturing-bom-routing',
    });
  }

  protected startNotesEdit(): void {
    if (!this.canEdit()) {
      return;
    }
    this.notesEditing.set(true);
  }

  protected cancelNotesEdit(): void {
    const s = this.summary();
    this.notesDraft.set(s?.notes ? [...s.notes] : []);
    this.notesEditing.set(false);
  }

  protected addNoteDraft(): void {
    this.notesDraft.update((rows) => [
      ...rows,
      {
        publicId: '',
        sortOrder: rows.length + 1,
        textAr: '',
        textEn: '',
        accentKind:
          rows.length % 2 === 0 ? BomRoutingNoteAccentKind.Primary : BomRoutingNoteAccentKind.Secondary,
      },
    ]);
  }

  protected updateNoteField(
    note: BomRoutingNoteDto,
    field: 'textAr' | 'textEn' | 'accentKind',
    value: string | number,
  ): void {
    this.notesDraft.update((rows) =>
      rows.map((row) =>
        row === note
          ? {
              ...row,
              [field]: field === 'accentKind' ? Number(value) : String(value),
            }
          : row,
      ),
    );
  }

  protected removeNoteDraft(note: BomRoutingNoteDto): void {
    this.notesDraft.update((rows) => rows.filter((row) => row !== note));
  }

  protected saveNotes(): void {
    const id = this.publicId();
    if (!id || !this.canEdit()) {
      return;
    }
    this.saving.set(true);
    this.bomsApi
      .updateRoutingNotes(
        id,
        this.notesDraft().map((note, index) => ({
          sortOrder: index + 1,
          textAr: note.textAr.trim(),
          textEn: note.textEn.trim(),
          accentKind: note.accentKind,
        })),
      )
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.notesEditing.set(false);
          this.success.set(this.i18n.translate('manufacturingRouting.notesSaveSuccess'));
          this.loadPage();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected onDiagramSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const id = this.publicId();
    if (!file || !id || !this.canEdit()) {
      return;
    }
    this.saving.set(true);
    this.bomsApi
      .uploadRoutingDiagram(id, file)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('manufacturingRouting.diagramUploadSuccess'));
          this.loadPage();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected removeDiagram(): void {
    const id = this.publicId();
    const attachmentId = this.summary()?.technicalDiagramAttachmentPublicId;
    if (!id || !attachmentId || !this.canEdit()) {
      return;
    }
    this.saving.set(true);
    this.bomsApi
      .deleteRoutingDiagram(id, attachmentId)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.revokeDiagramUrl();
          this.success.set(this.i18n.translate('manufacturingRouting.diagramDeleteSuccess'));
          this.loadPage();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected openDiagramPreview(): void {
    this.diagramPreviewOpen.set(true);
  }

  protected closeDiagramPreview(): void {
    this.diagramPreviewOpen.set(false);
  }

  protected onModalStatusChange(value: string): void {
    this.modalStatus.set(Number(value) as RoutingOperationStatusValue);
  }

  protected backToBom(): void {
    const id = this.publicId();
    if (id) {
      void this.router.navigate(['/app/manufacturing/boms', id]);
    } else {
      void this.router.navigate(['/app/manufacturing/boms']);
    }
  }

  private loadPage(): void {
    const id = this.publicId();
    if (!id || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.revokeDiagramUrl();

    forkJoin({
      summary: this.bomsApi.getRoutingSummary(id).pipe(catchError(() => of(null))),
      detail: this.bomsApi.getByPublicId(id).pipe(catchError(() => of(null))),
      workCenters: this.workCentersApi
        .listPaged({ pageNumber: 1, pageSize: 200, isActive: true })
        .pipe(catchError(() => of({ items: [] as WorkCenterListItemDto[] }))),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ summary, detail, workCenters }) => {
        if (!summary || !detail) {
          this.error.set(this.i18n.translate('manufacturingBomErrors.notFound'));
          this.summary.set(null);
          return;
        }
        this.summary.set(summary);
        this.bomDetail.set(detail);
        this.workCenters.set(workCenters.items ?? []);
        this.draftOperations.set(mapDetailOperationsToDraft(summary.operations));
        this.notesDraft.set(summary.notes ? [...summary.notes] : []);
        this.notesEditing.set(false);
        this.pageIndex.set(0);
        this.loadDiagramPreview(id, summary.technicalDiagramAttachmentPublicId);
      });
  }

  private loadDiagramPreview(bomId: string, attachmentId: string | null): void {
    if (!attachmentId) {
      return;
    }
    this.bomsApi.downloadRoutingDiagramBlob(bomId, attachmentId).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        this.diagramBlobUrl.set(url);
      },
    });
  }

  private revokeDiagramUrl(): void {
    const url = this.diagramBlobUrl();
    if (url) {
      URL.revokeObjectURL(url);
    }
    this.diagramBlobUrl.set(null);
  }

  private persistOperations(): void {
    const id = this.publicId();
    const detail = this.bomDetail();
    if (!id || !detail || !this.canEdit()) {
      return;
    }

    const payload: BomUpdatePayload = {
      yieldQty: detail.yieldQty,
      yieldUnitPublicId: detail.yieldUnitPublicId,
      effectiveFrom: detail.effectiveFrom,
      effectiveTo: detail.effectiveTo,
      isActive: detail.isActive,
      lines: detail.lines.map(
        (line): BomLinePayload => ({
          componentProductPublicId: line.componentProductPublicId,
          componentVariantPublicId: line.componentVariantPublicId,
          qty: line.qty,
          unitPublicId: line.unitPublicId,
          scrapPercentage: line.scrapPercentage,
          isByProduct: line.isByProduct,
          costSharePercentage: line.costSharePercentage,
          sortOrder: line.sortOrder,
        }),
      ),
      operations: draftOperationsToPayload(this.draftOperations()),
    };

    this.saving.set(true);
    this.bomsApi
      .update(id, payload)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.operationModalOpen.set(false);
          this.editingOperationId.set(null);
          this.success.set(this.i18n.translate('manufacturingRouting.operationsSaveSuccess'));
          this.loadPage();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      const key = resolveBomErrorKey(err);
      return key ? this.i18n.translate(key) : (err.message ?? this.i18n.translate('manufacturingRouting.errorGeneric'));
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('manufacturingRouting.errorForbidden');
    }
    return this.i18n.translate('manufacturingRouting.errorGeneric');
  }
}
