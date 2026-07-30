import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { resolveApiError } from '../../../../core/api/resolve-api-error.util';
import { formatDisplayDate } from '../../../../core/i18n/format-display-date.util';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import {
  InventoryTransferFulfillmentStatus,
  type InventoryTransferDetailDto,
  type InventoryTransferLineDto,
} from '../../../../core/inventory/inventory-transfer.model';
import { authHasInventoryTransferEditPermission } from '../../../../core/inventory/inventory-transfer-permissions';
import { mergeTransferLinesWithSerialCache } from '../../../../core/inventory/inventory-transfer-serial-cache.util';
import { InventoryTransfersService } from '../../../../core/inventory/inventory-transfers.service';

interface ReceiveLineState {
  line: InventoryTransferLineDto;
  receivedQty: number;
  receivedSerialNo: string;
  lineNote: string;
}

@Component({
  selector: 'app-inventory-transfer-receive',
  imports: [TranslatePipe, ReactiveFormsModule, RouterLink, FormFieldFooterComponent],
  templateUrl: './inventory-transfer-receive.component.html',
  styleUrl: './inventory-transfer-receive.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryTransferReceiveComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly transfersApi = inject(InventoryTransfersService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly detail = signal<InventoryTransferDetailDto | null>(null);
  protected readonly lineStates = signal<ReceiveLineState[]>([]);
  protected readonly lineSearch = signal('');
  protected readonly reportDiscrepancies = signal(false);
  protected readonly showFieldErrors = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    receiptNotes: ['', Validators.maxLength(1000)],
    receivedAtUtc: [this.nowLocalInput(), Validators.required],
  });

  protected readonly filteredLineStates = computed(() => {
    const q = this.lineSearch().trim().toLowerCase();
    const rows = this.lineStates();
    if (!q) {
      return rows;
    }
    return rows.filter((s) => {
      const hay = [
        s.line.productCode,
        s.line.productNameAr,
        s.line.productNameEn,
        s.line.serialNo ?? '',
        s.receivedSerialNo,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  });

  protected readonly hasSerialLines = computed(() =>
    this.lineStates().some((state) => this.isSerialLine(state)),
  );

  protected readonly receiverName = computed(() => {
    const u = this.auth.user();
    if (!u) {
      return '—';
    }
    return u.fullNameAr || u.fullNameEn || u.userName || '—';
  });

  protected readonly canReceive = computed(() => {
    const d = this.detail();
    if (!d) {
      return false;
    }
    return d.canCurrentUserReceive && this.hasPermission();
  });

  constructor() {
    effect(() => {
      if (!this.hasPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryTransferReceive.noPermission'), 'inventory-transfer-receive-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    if (!pid) {
      void this.router.navigate(['/app/inventory/transfers']);
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.load(pid);
  }

  protected hasPermission(): boolean {
    return authHasInventoryTransferEditPermission(this.auth);
  }

  protected formatTransferDate(iso: string): string {
    return formatDisplayDate(iso, this.i18n.lang());
  }

  protected warehouseName(kind: 'from' | 'to'): string {
    const d = this.detail();
    if (!d) {
      return '—';
    }
    if (kind === 'from') {
      return this.i18n.lang() === 'en' ? d.fromWarehouseNameEn : d.fromWarehouseNameAr;
    }
    return this.i18n.lang() === 'en' ? d.toWarehouseNameEn : d.toWarehouseNameAr;
  }

  protected lineProductLabel(line: InventoryTransferLineDto): string {
    const name = this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
    return `${name} (${line.productCode})`;
  }

  protected isSerialLine(state: ReceiveLineState): boolean {
    return Boolean(this.sentSerial(state));
  }

  protected sentSerial(state: ReceiveLineState): string {
    return state.line.serialNo?.trim() ?? '';
  }

  protected hasSerialMismatch(state: ReceiveLineState): boolean {
    if (!this.isSerialLine(state)) {
      return false;
    }
    const sent = this.sentSerial(state).toLowerCase();
    const received = state.receivedSerialNo.trim().toLowerCase();
    return !received || received !== sent;
  }

  protected serialsMatch(state: ReceiveLineState): boolean {
    return this.isSerialLine(state) && !this.hasSerialMismatch(state);
  }

  protected hasDiscrepancy(state: ReceiveLineState): boolean {
    return state.receivedQty !== state.line.expectedQty || this.hasSerialMismatch(state);
  }

  protected onReceivedQtyChange(state: ReceiveLineState, value: string): void {
    const n = Number(value);
    this.lineStates.update((rows) =>
      rows.map((r) =>
        r.line.publicId === state.line.publicId
          ? { ...r, receivedQty: Number.isFinite(n) ? n : 0 }
          : r,
      ),
    );
  }

  protected onLineNoteChange(state: ReceiveLineState, value: string): void {
    this.lineStates.update((rows) =>
      rows.map((r) => (r.line.publicId === state.line.publicId ? { ...r, lineNote: value } : r)),
    );
  }

  protected onReceivedSerialChange(state: ReceiveLineState, value: string): void {
    this.lineStates.update((rows) =>
      rows.map((r) => {
        if (r.line.publicId !== state.line.publicId) {
          return r;
        }
        const next = { ...r, receivedSerialNo: value };
        if (!this.isSerialLine(next)) {
          return next;
        }
        const sent = this.sentSerial(next).toLowerCase();
        const received = value.trim().toLowerCase();
        return {
          ...next,
          receivedQty: received && received === sent ? next.line.expectedQty : 0,
        };
      }),
    );
  }

  protected confirmReceive(reportDiscrepancies = false): void {
    const d = this.detail();
    if (!d || !this.hasPermission()) {
      return;
    }
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    if (!reportDiscrepancies && this.lineStates().some((state) => this.hasDiscrepancy(state))) {
      this.error.set(this.i18n.translate('inventoryTransferReceive.errorDiscrepancyRequiresReport'));
      return;
    }
    this.showFieldErrors.set(false);
    this.reportDiscrepancies.set(reportDiscrepancies);
    this.saving.set(true);
    const receivedAt = this.form.controls.receivedAtUtc.value;
    this.transfersApi
      .receive(d.publicId, {
        receivedAtUtc: receivedAt ? new Date(receivedAt).toISOString() : null,
        receiptNotes: this.form.controls.receiptNotes.value || null,
        reportDiscrepancies,
        lines: this.lineStates().map((s) => ({
          linePublicId: s.line.publicId,
          receivedQty: s.receivedQty,
          lineNote: this.resolveLineNoteForSubmit(s, reportDiscrepancies),
        })),
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => void this.router.navigate(['/app/inventory/transfers', d.publicId]),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected cancel(): void {
    void this.router.navigate(['/app/inventory/transfers']);
  }

  private load(publicId: string): void {
    this.loading.set(true);
    this.transfersApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (detail) => {
          this.detail.set(detail);
          if (detail.fulfillmentStatus === InventoryTransferFulfillmentStatus.Draft) {
            void this.router.navigate(['/app/inventory/transfers', publicId, 'edit']);
            return;
          }
          if (detail.fulfillmentStatus === InventoryTransferFulfillmentStatus.Received) {
            void this.router.navigate(['/app/inventory/transfers', publicId]);
            return;
          }
          if (
            detail.fulfillmentStatus !== InventoryTransferFulfillmentStatus.InTransit &&
            detail.fulfillmentStatus !== InventoryTransferFulfillmentStatus.PartiallyReceived
          ) {
            void this.router.navigate(['/app/inventory/transfers', publicId]);
            return;
          }
          if (!detail.canCurrentUserReceive) {
            void this.router.navigate(['/app/inventory/transfers', publicId]);
            return;
          }
          const lines = mergeTransferLinesWithSerialCache(detail.publicId, detail.lines);
          this.lineStates.set(
            lines.map((line) => {
              const sentSerial = line.serialNo?.trim() ?? '';
              return {
                line,
                receivedQty: line.expectedQty,
                receivedSerialNo: sentSerial,
                lineNote: line.lineNote ?? '',
              };
            }),
          );
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveLineNoteForSubmit(state: ReceiveLineState, reportDiscrepancies: boolean): string | null {
    if (state.lineNote.trim()) {
      return state.lineNote.trim();
    }
    if (
      reportDiscrepancies &&
      this.isSerialLine(state) &&
      this.hasSerialMismatch(state)
    ) {
      return this.i18n.translate('inventoryTransferReceive.serialMismatchNote', {
        sent: this.sentSerial(state),
        received: state.receivedSerialNo.trim() || '—',
      });
    }
    return null;
  }

  private nowLocalInput(): string {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }

  private resolveError(err: unknown): string {
    return resolveApiError(err, this.i18n, {
      forbiddenKey: 'inventoryTransferReceive.noPermission',
    });
  }
}
