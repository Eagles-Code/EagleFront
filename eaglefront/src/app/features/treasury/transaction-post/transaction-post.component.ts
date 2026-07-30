import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of, switchMap } from 'rxjs';
import { downloadDocumentAttachment } from '../../../core/document-attachment/document-attachment-actions.util';
import {
  DocumentAttachmentsSectionComponent,
  type DocumentAttachmentItem,
} from '../../../core/document-attachment/document-attachments-section.component';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { TreasuryTransactionType } from '../../../core/models/transaction.model';
import type {
  TransactionAttachmentDto,
  TransactionDetailDto,
} from '../../../core/models/transaction.model';
import { TransactionPrintService } from '../../../core/treasury/transaction-print.service';
import {
  TRANSACTION_PERMISSIONS,
  authHasTransactionPermission,
} from '../../../core/treasury/transactions-permissions';
import { TransactionsService } from '../../../core/treasury/transactions.service';
import { formatMoney } from '../../partners/partner.util';
import {
  canPostTransaction,
  formatTransactionDate,
  needsAdjustmentDirectionOnPost,
  paymentMethodLabelKey,
  resolveTransactionError,
  transactionTypeLabelKey,
} from '../transaction.util';

@Component({
  selector: 'app-transaction-post',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DocumentAttachmentsSectionComponent],
  templateUrl: './transaction-post.component.html',
  styleUrl: './transaction-post.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransactionPostComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly transactionPrint = inject(TransactionPrintService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(TransactionsService);

  protected readonly loading = signal(true);
  protected readonly posting = signal(false);
  protected readonly detail = signal<TransactionDetailDto | null>(null);
  protected readonly attachments = signal<TransactionAttachmentDto[]>([]);
  protected readonly attachmentDownloadBusyId = signal<string | null>(null);
  protected readonly postedJournalId = signal<string | null>(null);

  protected readonly postForm = this.fb.nonNullable.group({
    adjustmentIncreasesCash: [true],
  });

  protected readonly isAdjustment = computed(
    () => this.detail()?.transactionType === TreasuryTransactionType.Adjustment,
  );

  protected readonly needsAdjustmentDirection = computed(() => {
    const d = this.detail();
    return !!d && needsAdjustmentDirectionOnPost(d.transactionType);
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasApprovePermission(): boolean {
    return authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.approve);
  }

  protected hasPrintPermission(): boolean {
    return authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.print);
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostTransaction(d.status) && this.hasApprovePermission() && !this.posting();
  }

  protected formatDate = formatTransactionDate;
  protected typeLabelKey = transactionTypeLabelKey;
  protected methodLabelKey = paymentMethodLabelKey;

  protected money(v: number, code?: string): string {
    const m = formatMoney(v, this.i18n.lang());
    return code ? `${m} ${code}` : m;
  }

  protected attachmentItems(): DocumentAttachmentItem[] {
    return this.attachments().map((a) => ({
      publicId: a.publicId,
      fileName: a.fileName,
      fileSize: a.fileSize,
      uploadedAt: a.uploadedAt,
    }));
  }

  protected printTransaction(): void {
    const d = this.detail();
    if (!d || !this.hasPrintPermission()) {
      return;
    }
    this.transactionPrint.preview(d);
  }

  protected onAttachmentDownload(item: DocumentAttachmentItem): void {
    const d = this.detail();
    if (!d) {
      return;
    }
    this.attachmentDownloadBusyId.set(item.publicId);
    downloadDocumentAttachment(
      this.http,
      this.api.attachmentDownloadPath(d.publicId, item.publicId),
      item.fileName,
    )
      .pipe(
        finalize(() => this.attachmentDownloadBusyId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (err: unknown) => this.error.set(resolveTransactionError(err, this.i18n)),
      });
  }

  protected post(): void {
    if (!this.canPost()) {
      return;
    }
    const d = this.detail();
    if (!d) {
      return;
    }

    const raw = this.postForm.getRawValue();
    this.posting.set(true);
    this.api
      .post(d.publicId, {
        counterpartAccountPublicId: null,
        adjustmentIncreasesCash: this.isAdjustment() ? raw.adjustmentIncreasesCash : null,
      })
      .pipe(
        switchMap(() => this.api.getByPublicId(d.publicId)),
        finalize(() => this.posting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.detail.set(updated);
          this.postedJournalId.set(updated.journalEntryPublicId);
        },
        error: (err: unknown) => this.error.set(resolveTransactionError(err, this.i18n)),
      });
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/treasury/transactions');
  }

  private load(): void {
    const pid = this.route.snapshot.paramMap.get('publicId');
    if (!pid) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.api
      .getByPublicId(pid)
      .pipe(
        switchMap((detail) => {
          this.detail.set(detail);
          return this.api.listAttachments(pid).pipe(catchError(() => of([])));
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (list) => this.attachments.set(list),
        error: (err: unknown) => this.error.set(resolveTransactionError(err, this.i18n)),
      });
  }
}
