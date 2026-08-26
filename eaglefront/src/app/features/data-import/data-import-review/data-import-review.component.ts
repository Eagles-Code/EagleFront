import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, interval, map, startWith, switchMap, takeWhile, tap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  getDataImportEntityConfig,
  type DataImportEntityConfig,
} from '../../../core/master-data-imports/data-import-entity.config';
import { parseMasterDataImportSummary } from '../../../core/master-data-imports/master-data-import-dto-normalize';
import { MasterDataImportsService } from '../../../core/master-data-imports/master-data-imports.service';
import type { MasterDataImportBatchDetailDto } from '../../../core/models/master-data-import.model';
import {
  MD_COMMIT_FAILED,
  MD_COMMIT_NONE,
  MD_COMMIT_QUEUED,
  MD_COMMIT_RUNNING,
  MD_IMPORT_STATUS_DRAFT,
  MD_IMPORT_STATUS_POSTED,
  MD_LINE_ERROR,
} from '../../../core/models/master-data-import.model';
import { formatErrorRowNumbers, resolveMasterDataImportError } from '../data-import.util';

const COMMIT_POLL_MS = 2000;

@Component({
  selector: 'app-data-import-review',
  imports: [TranslatePipe],
  templateUrl: './data-import-review.component.html',
  styleUrl: './data-import-review.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataImportReviewComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(MasterDataImportsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly batch = signal<MasterDataImportBatchDetailDto | null>(null);
  protected readonly loading = signal(true);
  protected readonly acting = signal(false);
  protected readonly commitPolling = signal(false);
  protected readonly confirmCommit = signal(false);

  protected readonly entityRoute = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('entityType') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('entityType') ?? '' },
  );
  protected readonly batchId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('batchId') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('batchId') ?? '' },
  );
  protected readonly entityConfig = computed((): DataImportEntityConfig | null =>
    getDataImportEntityConfig(this.entityRoute()),
  );

  protected readonly isDraft = computed(() => this.batch()?.status === MD_IMPORT_STATUS_DRAFT);
  protected readonly isPosted = computed(() => this.batch()?.status === MD_IMPORT_STATUS_POSTED);
  protected readonly isCommitInProgress = computed(() => {
    const state = this.batch()?.commitState;
    return state === MD_COMMIT_QUEUED || state === MD_COMMIT_RUNNING;
  });
  protected readonly isCommitFailed = computed(() => this.batch()?.commitState === MD_COMMIT_FAILED);
  protected readonly canCommit = computed(() => {
    const b = this.batch();
    if (!b || !this.isDraft()) {
      return false;
    }
    if (b.hasErrors || this.isCommitInProgress()) {
      return false;
    }
    return b.commitState === MD_COMMIT_NONE || b.commitState === MD_COMMIT_FAILED;
  });

  protected readonly commitFailedMessage = computed(() => {
    const b = this.batch();
    if (!b?.commitErrorMessage?.trim()) {
      return this.i18n.translate('dataImport.commitFailed');
    }
    return resolveMasterDataImportError(this.i18n, 'MasterDataImport.CommitFailed', b.commitErrorMessage);
  });

  protected readonly summaryText = computed(() => {
    const b = this.batch();
    if (!b) {
      return '';
    }
    const s = parseMasterDataImportSummary(b.summaryJson);
    if (!s) {
      return '';
    }
    return this.i18n.translate('dataImport.summaryShort', {
      total: s.totalRows,
      valid: s.validCount,
      errors: s.errorCount,
    });
  });

  protected readonly errorRowsText = computed(() => {
    const rows = this.batch()?.errorRowNumbers ?? [];
    return formatErrorRowNumbers(rows);
  });

  protected readonly errorLineDetails = computed(() => {
    const b = this.batch();
    if (!b) {
      return [] as readonly { rowNumber: number; message: string }[];
    }
    return b.lines
      .filter((line) => this.isErrorLine(line))
      .map((line) => ({
        rowNumber: line.rowNumber,
        message: this.lineError(line),
      }))
      .sort((a, b) => a.rowNumber - b.rowNumber);
  });

  protected readonly visibleLines = computed(() => {
    const b = this.batch();
    if (!b) {
      return [];
    }
    if (this.showErrorsOnly() && b.hasErrors) {
      return b.lines.filter((line) => this.isErrorLine(line));
    }
    return b.lines;
  });

  protected readonly showErrorsOnly = signal(true);

  constructor() {
    effect(() => {
      const cfg = this.entityConfig();
      if (cfg && !this.hasImportPermission(cfg)) {
        toastPermissionWarning(
          this.toast,
          this.i18n.translate('dataImport.noPermission'),
          `data-import-review-perm-${cfg.route}`,
        );
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const entityType = params.get('entityType');
      const batchId = params.get('batchId');
      const cfg = getDataImportEntityConfig(entityType);
      if (cfg && batchId) {
        this.loadBatch(cfg.route, batchId);
      }
    });
  }

  protected hasImportPermission(cfg: DataImportEntityConfig): boolean {
    return this.auth.hasPermission(cfg.createPermission) || this.auth.tokenHasPermission(cfg.createPermission);
  }

  protected lineError(line: { errorMessage: string | null; errorCode: string | null }): string {
    return resolveMasterDataImportError(this.i18n, line.errorCode, line.errorMessage);
  }

  protected isErrorLine(line: {
    lineStatus: number;
    errorCode: string | null;
    errorMessage: string | null;
  }): boolean {
    return (
      line.lineStatus === MD_LINE_ERROR ||
      !!line.errorCode?.trim() ||
      !!line.errorMessage?.trim()
    );
  }

  protected toggleErrorsOnly(): void {
    this.showErrorsOnly.update((v) => !v);
  }

  protected displayValue(fields: Record<string, string | null>, key: string): string {
    return fields[key] ?? '—';
  }

  protected requestCommit(): void {
    this.confirmCommit.set(true);
  }

  protected cancelCommitConfirm(): void {
    this.confirmCommit.set(false);
  }

  protected commitBatch(): void {
    const cfg = this.entityConfig();
    const b = this.batch();
    if (!cfg || !b || !this.canCommit()) {
      return;
    }
    this.acting.set(true);
    this.api
      .commit(cfg.route, b.publicId)
      .pipe(finalize(() => this.acting.set(false)))
      .subscribe({
        next: (detail) => {
          this.confirmCommit.set(false);
          this.batch.set(detail);
          this.startCommitPolling(cfg.route, b.publicId);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected retryCommit(): void {
    this.requestCommit();
  }

  protected cancelBatch(): void {
    const cfg = this.entityConfig();
    const b = this.batch();
    if (!cfg || !b || !this.isDraft() || this.isCommitInProgress()) {
      return;
    }
    this.acting.set(true);
    this.api
      .cancel(cfg.route, b.publicId)
      .pipe(finalize(() => this.acting.set(false)))
      .subscribe({
        next: () => void this.router.navigate(['/app/data-import', cfg.route]),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected reUpload(): void {
    const cfg = this.entityConfig();
    if (cfg) {
      void this.router.navigate(['/app/data-import', cfg.route]);
    }
  }

  private loadBatch(route: string, batchPublicId: string): void {
    this.loading.set(true);
    this.api
      .getBatch(route as DataImportEntityConfig['route'], batchPublicId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (detail) => {
          this.batch.set(detail);
          this.showErrorsOnly.set(detail.hasErrors);
          if (this.isBatchCommitInProgress(detail)) {
            this.startCommitPolling(route as DataImportEntityConfig['route'], batchPublicId);
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private startCommitPolling(route: DataImportEntityConfig['route'], batchPublicId: string): void {
    if (this.commitPolling()) {
      return;
    }
    this.commitPolling.set(true);

    interval(COMMIT_POLL_MS)
      .pipe(
        startWith(0),
        switchMap(() => this.api.getBatch(route, batchPublicId)),
        tap((detail) => this.batch.set(detail)),
        takeWhile((detail) => this.isBatchCommitInProgress(detail), true),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.commitPolling.set(false)),
      )
      .subscribe({
        next: (detail) => {
          if (detail.status === MD_IMPORT_STATUS_POSTED) {
            this.success.set(this.i18n.translate('dataImport.commitSuccess'));
          } else if (detail.commitState === MD_COMMIT_FAILED) {
            this.error.set(this.commitFailedMessage());
          }
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private isBatchCommitInProgress(detail: MasterDataImportBatchDetailDto): boolean {
    return detail.commitState === MD_COMMIT_QUEUED || detail.commitState === MD_COMMIT_RUNNING;
  }

  private resolveError(err: unknown): string {
    if (err && typeof err === 'object' && 'message' in err) {
      const msg = String((err as { message?: string }).message ?? '');
      const code = 'code' in err ? String((err as { code?: string }).code ?? '') : null;
      return resolveMasterDataImportError(this.i18n, code, msg);
    }
    return this.i18n.translate('dataImport.errorGeneric');
  }
}
