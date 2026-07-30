import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, finalize, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { PartnerListItemDto } from '../../../../core/models/partner.model';
import { PartnerType } from '../../../../core/models/partner.model';
import { PartnersService } from '../../../../core/partners/partners.service';
import { authHasPurchaseRequestCreatePermission } from '../../../../core/purchases/purchase-request-permissions';
import { DocumentStatus } from '../../../../core/purchases/purchase-request.model';
import type { PurchaseRequestListItemDto } from '../../../../core/purchases/purchase-request.model';
import { PurchaseRequestsService } from '../../../../core/purchases/purchase-requests.service';
import { RfqsService } from '../../../../core/purchases/rfqs.service';

const PR_SEARCH_DEBOUNCE_MS = 300;

interface PrSearchOption {
  publicId: string;
  documentNo: string;
  supplierName: string;
  branchName: string;
}

@Component({
  selector: 'app-add-edit-rfq',
  imports: [TranslatePipe, FormsModule, RouterLink],
  templateUrl: './add-edit-rfq.component.html',
  styleUrl: './add-edit-rfq.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditRfqComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly api = inject(RfqsService);
  private readonly prApi = inject(PurchaseRequestsService);
  private readonly partnersApi = inject(PartnersService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly prSearchRequest = new Subject<string>();
  protected readonly i18n = inject(I18nService);

  protected readonly purchaseRequestPublicId = signal('');
  protected readonly selectedSupplierIds = signal<string[]>([]);
  protected readonly suppliers = signal<PartnerListItemDto[]>([]);
  protected readonly notesAr = signal('');
  protected readonly notesEn = signal('');
  protected readonly saving = signal(false);  protected readonly prDocumentNo = signal<string | null>(null);
  protected readonly prSearch = signal('');
  protected readonly prPickerOpen = signal(false);
  protected readonly prSearchLoading = signal(false);
  protected readonly prOptions = signal<PrSearchOption[]>([]);

  constructor() {
    effect(() => {
      if (!this.hasCreatePermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('rfqForm.noPermission'), 'add-edit-rfq-perm-0');
      }
    });

    this.prSearchRequest
      .pipe(
        debounceTime(PR_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 1) {
            this.prOptions.set([]);
            return EMPTY;
          }
          this.prSearchLoading.set(true);
          return this.prApi
            .listPaged({
              pageNumber: 1,
              pageSize: 20,
              search: trimmed,
              status: DocumentStatus.Approved,
            })
            .pipe(
              map((page) => (page.items ?? []).map((row) => this.toPrOption(row))),
              catchError(() => of([] as PrSearchOption[])),
              finalize(() => this.prSearchLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.prOptions.set(items));

    const prPid = this.route.snapshot.queryParamMap.get('purchaseRequestPublicId') ?? '';
    if (prPid) {
      this.purchaseRequestPublicId.set(prPid);
      this.loadPr(prPid);
    }
    this.partnersApi
      .listPaged({ pageNumber: 1, pageSize: 200, partnerType: PartnerType.Supplier })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => of({ items: [] as PartnerListItemDto[], pageNumber: 1, pageSize: 200, totalCount: 0, totalPages: 0 })),
      )
      .subscribe((page) => this.suppliers.set(page.items ?? []));
  }

  protected hasCreatePermission(): boolean {
    return authHasPurchaseRequestCreatePermission(this.auth);
  }

  protected onPrSearchInput(value: string): void {
    this.prSearch.set(value);
    this.prPickerOpen.set(true);
    this.purchaseRequestPublicId.set('');
    this.prDocumentNo.set(null);
    this.prSearchRequest.next(value);
  }

  protected selectPrOption(option: PrSearchOption): void {
    this.prSearch.set(`#${option.documentNo}`);
    this.prPickerOpen.set(false);
    this.purchaseRequestPublicId.set(option.publicId);
    this.prDocumentNo.set(option.documentNo);  }

  protected clearPr(): void {
    this.prSearch.set('');
    this.purchaseRequestPublicId.set('');
    this.prDocumentNo.set(null);
    this.prOptions.set([]);
  }

  protected loadPr(id?: string): void {
    const publicId = (id ?? this.purchaseRequestPublicId()).trim();
    if (!publicId) return;
    this.prApi
      .getByPublicId(publicId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.error.set(this.i18n.translate('rfqForm.loadPrError'));
          return of(null);
        }),
      )
      .subscribe((pr) => {
        if (!pr) return;
        this.purchaseRequestPublicId.set(pr.publicId);
        this.prDocumentNo.set(pr.documentNo);
        this.prSearch.set(`#${pr.documentNo}`);
      });
  }

  protected toggleSupplier(publicId: string, checked: boolean): void {
    this.selectedSupplierIds.update((ids) =>
      checked ? Array.from(new Set([...ids, publicId])) : ids.filter((id) => id !== publicId),
    );
  }

  protected isSelected(publicId: string): boolean {
    return this.selectedSupplierIds().includes(publicId);
  }

  protected supplierName(s: PartnerListItemDto): string {
    return this.i18n.lang() === 'en' ? s.nameEn || s.nameAr : s.nameAr || s.nameEn;
  }

  protected save(): void {
    const prPid = this.purchaseRequestPublicId().trim();
    const suppliers = this.selectedSupplierIds();
    if (!prPid) {
      this.error.set(this.i18n.translate('rfqForm.prRequired'));
      return;
    }
    if (!suppliers.length) {
      this.error.set(this.i18n.translate('rfqForm.suppliersRequired'));
      return;
    }
    this.saving.set(true);    this.api
      .createFromPurchaseRequest({
        purchaseRequestPublicId: prPid,
        supplierPartnerPublicIds: suppliers,
        notesAr: this.notesAr().trim() || null,
        notesEn: this.notesEn().trim() || null,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('rfqForm.saveError'));
          return of(null);
        }),
      )
      .subscribe((id) => {
        if (id) void this.router.navigate(['/app/purchases/rfqs', id]);
      });
  }

  private toPrOption(row: PurchaseRequestListItemDto): PrSearchOption {
    const supplierAr = row.supplierNameAr?.trim();
    const supplierEn = row.supplierNameEn?.trim();
    const supplierName =
      this.i18n.lang() === 'en' ? supplierEn || supplierAr || '—' : supplierAr || supplierEn || '—';
    const branchName = this.i18n.lang() === 'en' ? row.branchNameEn : row.branchNameAr;
    return {
      publicId: row.publicId,
      documentNo: row.documentNo,
      supplierName,
      branchName,
    };
  }
}
