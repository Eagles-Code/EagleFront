import { Injectable, inject, signal } from '@angular/core';
import { Subject, Subscription, interval } from 'rxjs';
import { startWith, switchMap } from 'rxjs/operators';
import { I18nService } from '../i18n/i18n.service';
import type { MasterDataImportBatchDetailDto } from '../models/master-data-import.model';
import { MD_COMMIT_FAILED, MD_IMPORT_STATUS_POSTED } from '../models/master-data-import.model';
import { ToastService } from '../ui/toast.service';
import { resolveMasterDataImportError } from '../../features/data-import/data-import.util';
import {
  getDataImportEntityConfig,
  type DataImportEntityRoute,
} from './data-import-entity.config';
import { MasterDataImportsService } from './master-data-imports.service';

const COMMIT_POLL_MS = 2000;
const SUCCESS_DISMISS_MS = 4500;

export type MasterDataImportCommitJobStatus = 'running' | 'success' | 'failed';

export interface MasterDataImportCommitJob {
  entityRoute: DataImportEntityRoute;
  batchPublicId: string;
  entityTitleKey: string;
  sourceFileName: string | null;
  status: MasterDataImportCommitJobStatus;
  errorMessage: string | null;
}

@Injectable({ providedIn: 'root' })
export class MasterDataImportCommitTrackerService {
  private readonly api = inject(MasterDataImportsService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);

  private readonly jobsSignal = signal<readonly MasterDataImportCommitJob[]>([]);
  readonly jobs = this.jobsSignal.asReadonly();

  private readonly batchUpdateSubject = new Subject<{
    batchPublicId: string;
    detail: MasterDataImportBatchDetailDto;
  }>();
  readonly batchUpdates$ = this.batchUpdateSubject.asObservable();

  private readonly polls = new Map<string, Subscription>();
  private readonly dismissTimers = new Map<string, ReturnType<typeof setTimeout>>();

  trackCommit(
    entityRoute: DataImportEntityRoute,
    batchPublicId: string,
    sourceFileName?: string | null,
  ): void {
    const id = batchPublicId.trim();
    if (!id || this.polls.has(id)) {
      return;
    }

    const cfg = getDataImportEntityConfig(entityRoute);
    if (!cfg) {
      return;
    }

    this.clearDismissTimer(id);
    this.upsertJob({
      entityRoute,
      batchPublicId: id,
      entityTitleKey: cfg.titleKey,
      sourceFileName: sourceFileName?.trim() || null,
      status: 'running',
      errorMessage: null,
    });

    const sub = interval(COMMIT_POLL_MS)
      .pipe(
        startWith(0),
        switchMap(() => this.api.getBatch(entityRoute, id)),
      )
      .subscribe({
        next: (detail) => {
          this.batchUpdateSubject.next({ batchPublicId: id, detail });

          if (detail.status === MD_IMPORT_STATUS_POSTED) {
            this.finishJob(id, 'success');
            return;
          }
          if (detail.commitState === MD_COMMIT_FAILED) {
            this.finishJob(id, 'failed', detail.commitErrorMessage);
          }
        },
      });

    this.polls.set(id, sub);
  }

  dismissJob(batchPublicId: string): void {
    this.removeJob(batchPublicId);
  }

  reviewPath(job: MasterDataImportCommitJob): string {
    return `/app/data-import/${job.entityRoute}/${job.batchPublicId}`;
  }

  jobMessage(job: MasterDataImportCommitJob): string {
    const entity = this.i18n.translate(job.entityTitleKey);
    if (job.status === 'running') {
      return this.i18n.translate('dataImport.commitFloatInProgress', { entity });
    }
    if (job.status === 'success') {
      return this.i18n.translate('dataImport.commitFloatSuccess', { entity });
    }
    return this.i18n.translate('dataImport.commitFloatFailed', { entity });
  }

  private finishJob(
    batchPublicId: string,
    status: 'success' | 'failed',
    commitErrorMessage?: string | null,
  ): void {
    this.stopPolling(batchPublicId);

    const errorMessage =
      status === 'failed'
        ? resolveMasterDataImportError(
            this.i18n,
            'MasterDataImport.CommitFailed',
            commitErrorMessage ?? null,
          )
        : null;

    this.patchJob(batchPublicId, { status, errorMessage });

    const job = this.jobsSignal().find((item) => item.batchPublicId === batchPublicId);
    if (!job) {
      return;
    }

    if (status === 'success') {
      this.toast.success(this.jobMessage({ ...job, status: 'success', errorMessage: null }));
      this.scheduleDismiss(batchPublicId);
      return;
    }

    this.toast.error(this.jobMessage({ ...job, status: 'failed', errorMessage }));
  }

  private scheduleDismiss(batchPublicId: string): void {
    this.clearDismissTimer(batchPublicId);
    const timerId = setTimeout(() => this.removeJob(batchPublicId), SUCCESS_DISMISS_MS);
    this.dismissTimers.set(batchPublicId, timerId);
  }

  private clearDismissTimer(batchPublicId: string): void {
    const timerId = this.dismissTimers.get(batchPublicId);
    if (timerId) {
      clearTimeout(timerId);
      this.dismissTimers.delete(batchPublicId);
    }
  }

  private stopPolling(batchPublicId: string): void {
    this.polls.get(batchPublicId)?.unsubscribe();
    this.polls.delete(batchPublicId);
  }

  private removeJob(batchPublicId: string): void {
    this.stopPolling(batchPublicId);
    this.clearDismissTimer(batchPublicId);
    this.jobsSignal.update((jobs) => jobs.filter((job) => job.batchPublicId !== batchPublicId));
  }

  private upsertJob(job: MasterDataImportCommitJob): void {
    this.jobsSignal.update((jobs) => {
      const index = jobs.findIndex((item) => item.batchPublicId === job.batchPublicId);
      if (index === -1) {
        return [...jobs, job];
      }
      const next = [...jobs];
      next[index] = job;
      return next;
    });
  }

  private patchJob(
    batchPublicId: string,
    patch: Partial<Pick<MasterDataImportCommitJob, 'status' | 'errorMessage'>>,
  ): void {
    this.jobsSignal.update((jobs) =>
      jobs.map((job) => (job.batchPublicId === batchPublicId ? { ...job, ...patch } : job)),
    );
  }
}
