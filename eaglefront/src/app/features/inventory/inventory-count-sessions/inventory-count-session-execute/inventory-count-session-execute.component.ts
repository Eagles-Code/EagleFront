import { createToastSuccessSignal, createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { DecimalFormatPipe } from '../../../../core/currency';
import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, forkJoin, of, type Observable } from 'rxjs';
import { catchError, debounceTime, finalize, map, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  InventoryCountDocumentStatus,
  inventoryCountLineUiStatus,
  type InventoryCountLineUiStatus,
  type InventoryCountSessionDetailDto,
  type InventoryCountSessionLineDto,
} from '../../../../core/inventory/inventory-count-session.model';
import {
  authHasInventoryCountEditPermission,
  authHasInventoryCountViewPermission,
} from '../../../../core/inventory/inventory-count-session-permissions';
import { authHasModuleApprovePermission } from '../../../../core/permissions/document-action-permissions';
import {
  collectServerCountedQtyUpdates,
  countLinesWithCountedQty,
  mergedCountedQtysPersisted,
  hasUnsavedCountedQtyChanges,
} from '../../../../core/inventory/inventory-count-session-counted-qty.util';
import { InventoryBalancesService } from '../../../../core/inventory/inventory-balances.service';
import { InventoryCountSessionsService } from '../../../../core/inventory/inventory-count-sessions.service';
import {
  clearLocalDraft,
  isLocalInventoryCountLineId,
  loadLineEdits,
  loadPendingLines,
  pendingLineToSessionLine,
  saveLineEdits,
  savePendingLines,
  toLocalInventoryCountLineId,
  type InventoryCountSessionPendingLine,
} from '../../../../core/inventory/inventory-count-session-local-draft';
import type { ProductListItemDto } from '../../../../core/models/product.model';
import { ProductsService } from '../../../../core/products/products.service';
import { resolveInventoryCountSessionError } from '../inventory-count-session-error.util';

interface LocalLineState {
  countedQty: number | null;
  dirty: boolean;
}

interface ChangeLogEntry {
  message: string;
  at: Date;
}

const NOTES_KEY_PREFIX = 'eagle.countSession.notes.';
const LINE_PAGE_SIZE = 10;

@Component({
  selector: 'app-inventory-count-session-execute',
  imports: [TranslatePipe, RouterLink, DecimalPipe,
    DecimalFormatPipe,
  ],
  templateUrl: './inventory-count-session-execute.component.html',
  styleUrl: './inventory-count-session-execute.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryCountSessionExecuteComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly sessionsApi = inject(InventoryCountSessionsService);
  private readonly balancesApi = inject(InventoryBalancesService);
  private readonly productsApi = inject(ProductsService);
  private readonly productSearchRequest = new Subject<string>();
  protected readonly i18n = inject(I18nService);

  protected readonly DocumentStatus = InventoryCountDocumentStatus;
  protected readonly linePageSize = LINE_PAGE_SIZE;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly detail = signal<InventoryCountSessionDetailDto | null>(null);
  protected readonly lineEdits = signal<Record<string, LocalLineState>>({});
  protected readonly pendingLines = signal<InventoryCountSessionPendingLine[]>([]);
  protected readonly showConfirm = signal(false);
  protected readonly showAddProduct = signal(false);
  protected readonly productSearch = signal('');
  protected readonly productResults = signal<ProductListItemDto[]>([]);
  protected readonly changeLog = signal<ChangeLogEntry[]>([]);
  protected readonly notes = signal('');
  protected readonly linePageIndex = signal(0);

  protected readonly isReadOnly = computed(
    () => this.detail()?.status === InventoryCountDocumentStatus.Posted,
  );

  protected readonly hasLocalDraft = computed(() => {
    const d = this.detail();
    if (!d) {
      return false;
    }
    return hasUnsavedCountedQtyChanges(d, this.mergedLines(), this.pendingLines().length > 0);
  });

  protected readonly mergedLines = computed(() => {
    const d = this.detail();
    if (!d) {
      return [];
    }
    const edits = this.lineEdits();
    const serverLines = d.lines.map((line) => {
      const local = edits[line.publicId];
      const countedQty = local !== undefined ? local.countedQty : line.countedQty;
      const diff =
        countedQty == null ? line.differenceQty : countedQty - line.systemQty;
      return { ...line, countedQty, differenceQty: diff };
    });
    const pending = this.pendingLines().map((p) => {
      const line = pendingLineToSessionLine(p);
      const local = edits[line.publicId];
      if (local === undefined) {
        return line;
      }
      const countedQty = local.countedQty;
      const diff = countedQty == null ? line.differenceQty : countedQty - line.systemQty;
      return { ...line, countedQty, differenceQty: diff };
    });
    return [...serverLines, ...pending];
  });

  protected readonly pagedLines = computed(() => {
    const all = this.mergedLines();
    const idx = this.linePageIndex();
    const start = idx * LINE_PAGE_SIZE;
    return all.slice(start, start + LINE_PAGE_SIZE);
  });

  protected readonly lineTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.mergedLines().length / LINE_PAGE_SIZE)),
  );

  protected readonly stats = computed(() => {
    const lines = this.mergedLines();
    let completed = 0;
    let deficit = 0;
    let surplus = 0;
    let match = 0;
    for (const line of lines) {
      const st = inventoryCountLineUiStatus(line);
      if (st !== 'pending') {
        completed++;
      }
      if (st === 'deficit') {
        deficit++;
      } else if (st === 'surplus') {
        surplus++;
      } else if (st === 'match') {
        match++;
      }
    }
    return { total: lines.length, completed, deficit, surplus, match, pending: lines.length - completed };
  });

  constructor() {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = params.get('publicId');
          if (!id || !authHasInventoryCountViewPermission(this.auth)) {
            this.loading.set(false);
            return EMPTY;
          }
          this.loading.set(true);
          return this.sessionsApi.getByPublicId(id).pipe(
            finalize(() => this.loading.set(false)),
            catchError((err) => {
              this.error.set(resolveInventoryCountSessionError(err, this.i18n));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((d) => {
        const pending = loadPendingLines(d.publicId);
        this.detail.set(d);
        this.pendingLines.set(pending);
        this.lineEdits.set(this.restoreLineEdits(d, pending));
        this.linePageIndex.set(0);
        this.notes.set(this.loadNotes(d.publicId));
      });

    this.productSearchRequest
      .pipe(
        debounceTime(300),
        switchMap((term) => {
          const q = term.trim();
          if (q.length < 2) {
            return of([]);
          }
          return this.productsApi
            .listPaged({ pageNumber: 1, pageSize: 20, search: q })
            .pipe(
              map((res) => res.items ?? []),
              catchError(() => of([])),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.productResults.set(items));
  }

  protected hasEditPermission(): boolean {
    return authHasInventoryCountEditPermission(this.auth);
  }

  protected hasDocumentApprovePermission(): boolean {
    return authHasModuleApprovePermission(this.auth, 'inventory.count');
  }

  protected sessionTitle(d: InventoryCountSessionDetailDto): string {
    return this.i18n.lang() === 'en' ? d.nameEn || d.nameAr : d.nameAr || d.nameEn;
  }

  protected warehouseName(d: InventoryCountSessionDetailDto): string {
    return this.i18n.lang() === 'en' ? d.warehouseNameEn : d.warehouseNameAr;
  }

  protected productName(line: InventoryCountSessionLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected unitName(line: InventoryCountSessionLineDto): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected formatDate(dateLike: string | null): string {
    if (!dateLike) {
      return '—';
    }
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) {
      return '—';
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
  }

  protected lineStatus(line: InventoryCountSessionLineDto): InventoryCountLineUiStatus {
    return inventoryCountLineUiStatus(line);
  }

  protected lineStatusLabel(st: InventoryCountLineUiStatus): string {
    return this.i18n.translate(`inventoryCountSession.lineStatus.${st}`);
  }

  protected lineStatusClass(st: InventoryCountLineUiStatus): string {
    return `ice-line-badge--${st}`;
  }

  protected onCountedInput(line: InventoryCountSessionLineDto, raw: string): void {
    if (this.isReadOnly()) {
      return;
    }
    const parsed = raw.trim() === '' ? null : Number(raw);
    const countedQty =
      parsed === null || !Number.isFinite(parsed) ? null : parsed;

    if (isLocalInventoryCountLineId(line.publicId)) {
      const localId = line.publicId.replace(/^local:/, '');
      this.pendingLines.update((rows) =>
        rows.map((p) => (p.localId === localId ? { ...p, countedQty } : p)),
      );
      const d = this.detail();
      if (d) {
        savePendingLines(d.publicId, this.pendingLines());
      }
      return;
    }

    const edits = { ...this.lineEdits() };
    edits[line.publicId] = { countedQty, dirty: true };
    this.lineEdits.set(edits);
    const d = this.detail();
    if (d) {
      saveLineEdits(d.publicId, edits);
    }
  }

  protected displayCounted(line: InventoryCountSessionLineDto): string {
    return line.countedQty == null ? '' : String(line.countedQty);
  }

  protected saveDraft(): void {
    const d = this.detail();
    if (!d || this.isReadOnly() || !this.hasEditPermission()) {
      return;
    }
    if (!this.hasLocalDraft()) {
      this.buildNotesSaver(d.publicId)();
      this.success.set(this.i18n.translate('inventoryCountSession.saveSuccess'));
      return;
    }

    this.saving.set(true);
    const saveNotes = this.buildNotesSaver(d.publicId);

    const mergedSnapshot = this.mergedLines();

    this.persistSessionToServer(d, mergedSnapshot)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (refreshed: InventoryCountSessionDetailDto) => {
          saveNotes();
          clearLocalDraft(d.publicId);
          this.detail.set(refreshed);
          this.pendingLines.set([]);
          this.lineEdits.set({});
          const entered = countLinesWithCountedQty(refreshed.lines);
          const verified = mergedCountedQtysPersisted(mergedSnapshot, refreshed.lines);
          this.pushLog(this.i18n.translate('inventoryCountSession.saveSuccess'));
          if (verified) {
            this.success.set(
              this.i18n.translate('inventoryCountSession.saveSuccessWithCounts', {
                entered: String(entered),
                total: String(refreshed.lines.length),
              }),
            );
          } else {
            this.error.set(this.i18n.translate('inventoryCountSession.saveVerifyFailed'));
          }
        },
        error: (err: unknown) => this.error.set(resolveInventoryCountSessionError(err, this.i18n)),
      });
  }

  protected openApproveModal(): void {
    const s = this.stats();
    if (s.total === 0) {
      this.error.set(this.i18n.translate('inventoryCountSession.postNeedsLines'));
      return;
    }
    if (s.pending > 0) {
      this.error.set(this.i18n.translate('inventoryCountSession.postNeedsCounts'));
      return;
    }
    this.showConfirm.set(true);
  }

  protected closeConfirm(): void {
    this.showConfirm.set(false);
  }

  protected confirmApprove(): void {
    const d = this.detail();
    if (!d || !this.hasDocumentApprovePermission()) {
      return;
    }
    this.saving.set(true);
    const mergedSnapshot = this.mergedLines();
    const post$ = this.hasLocalDraft()
      ? this.persistSessionToServer(d, mergedSnapshot).pipe(
          switchMap(() => this.sessionsApi.post(d.publicId)),
        )
      : this.sessionsApi.post(d.publicId);

    post$
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          clearLocalDraft(d.publicId);
          this.showConfirm.set(false);
          void this.router.navigate(['/app/inventory/count-sessions']);
        },
        error: (err: unknown) => this.error.set(resolveInventoryCountSessionError(err, this.i18n)),
      });
  }

  protected openAddProduct(): void {
    if (this.isReadOnly()) {
      return;
    }
    this.showAddProduct.set(true);
    this.productSearch.set('');
    this.productResults.set([]);
  }

  protected closeAddProduct(): void {
    this.showAddProduct.set(false);
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productSearchRequest.next(value);
  }

  protected addProduct(p: ProductListItemDto): void {
    const d = this.detail();
    if (!d || this.isReadOnly()) {
      return;
    }
    if (this.mergedLines().some((line) => line.productPublicId === p.publicId)) {
      this.error.set(this.i18n.translate('inventoryCountSession.productDuplicate'));
      return;
    }

    this.balancesApi
      .listPaged({
        pageNumber: 1,
        pageSize: 1,
        warehousePublicId: d.warehousePublicId,
        productPublicId: p.publicId,
      })
      .pipe(
        map((res) => res.items?.[0]?.onHandQty ?? 0),
        catchError(() => of(0)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((systemQty) => {
        const row: InventoryCountSessionPendingLine = {
          localId: crypto.randomUUID(),
          productPublicId: p.publicId,
          productCode: p.code,
          productNameAr: p.nameAr,
          productNameEn: p.nameEn,
          unitPublicId: p.baseUnitPublicId ?? '',
          unitNameAr: p.baseUnitNameAr ?? '—',
          unitNameEn: p.baseUnitNameEn ?? '—',
          systemQty,
          countedQty: null,
        };
        this.pendingLines.update((rows) => [...rows, row]);
        savePendingLines(d.publicId, this.pendingLines());
        this.showAddProduct.set(false);
        this.pushLog(`${p.code} — ${this.i18n.lang() === 'en' ? p.nameEn : p.nameAr}`);
      });
  }

  protected scanBarcode(): void {
    if (this.isReadOnly()) {
      return;
    }
    const code = prompt(this.i18n.translate('inventoryCountSession.scanPrompt'));
    if (!code?.trim()) {
      return;
    }
    this.onProductSearchInput(code.trim());
    this.productsApi
      .listPaged({ pageNumber: 1, pageSize: 5, search: code.trim() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const first = res.items?.[0];
          if (first) {
            this.addProduct(first);
          } else {
            this.error.set(this.i18n.translate('inventoryCountSession.genericError'));
          }
        },
        error: (err) => this.error.set(resolveInventoryCountSessionError(err, this.i18n)),
      });
  }

  protected onNotesInput(value: string): void {
    this.notes.set(value);
    const d = this.detail();
    if (d) {
      this.buildNotesSaver(d.publicId)();
    }
  }

  protected goLinePage(p: number): void {
    const max = this.lineTotalPages() - 1;
    this.linePageIndex.set(Math.max(0, Math.min(max, p)));
  }

  protected lineRowIndex(globalIndex: number): number {
    return this.linePageIndex() * LINE_PAGE_SIZE + globalIndex + 1;
  }

  protected formatLogTime(at: Date): string {
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return at.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  }

  private pushLog(message: string): void {
    this.changeLog.update((list) => [{ message, at: new Date() }, ...list].slice(0, 20));
  }

  private loadNotes(publicId: string): string {
    try {
      return localStorage.getItem(`${NOTES_KEY_PREFIX}${publicId}`) ?? '';
    } catch {
      return '';
    }
  }

  private buildNotesSaver(publicId: string): () => void {
    return () => {
      try {
        localStorage.setItem(`${NOTES_KEY_PREFIX}${publicId}`, this.notes());
      } catch {
        /* ignore */
      }
    };
  }

  private restoreLineEdits(
    d: InventoryCountSessionDetailDto,
    pending: InventoryCountSessionPendingLine[],
  ): Record<string, LocalLineState> {
    const snapshot = loadLineEdits(d.publicId);
    const out: Record<string, LocalLineState> = {};
    for (const [lineId, v] of Object.entries(snapshot)) {
      const onServer = d.lines.some((l) => l.publicId === lineId);
      const onPending = pending.some((p) => toLocalInventoryCountLineId(p.localId) === lineId);
      if (onServer && !onPending) {
        out[lineId] = { countedQty: v.countedQty, dirty: true };
      }
    }
    return out;
  }

  private persistSessionToServer(
    d: InventoryCountSessionDetailDto,
    mergedSnapshot: InventoryCountSessionLineDto[],
  ): Observable<InventoryCountSessionDetailDto> {
    const pending = [...this.pendingLines()];

    const addLines$: Observable<readonly string[]> =
      pending.length === 0
        ? of([])
        : forkJoin(
            pending.map((p) =>
              this.sessionsApi.addLine(d.publicId, {
                productPublicId: p.productPublicId,
                countedQty: p.countedQty,
              }),
            ),
          );

    return addLines$.pipe(
      switchMap(() => this.sessionsApi.getByPublicId(d.publicId)),
      switchMap((refreshed: InventoryCountSessionDetailDto) => {
        const qtyUpdates = collectServerCountedQtyUpdates(refreshed, mergedSnapshot);
        const updates = qtyUpdates.map((u) =>
          this.sessionsApi.updateLine(d.publicId, u.linePublicId, {
            countedQty: u.countedQty,
          }),
        );
        if (updates.length === 0) {
          return of(refreshed);
        }
        return forkJoin(updates).pipe(
          switchMap(() => this.sessionsApi.getByPublicId(d.publicId)),
        );
      }),
    );
  }
}
