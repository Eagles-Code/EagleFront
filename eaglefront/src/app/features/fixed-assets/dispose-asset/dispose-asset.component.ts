import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, of, Subject, switchMap } from 'rxjs';
import { AccountsService } from '../../../core/accounting/accounts.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldComponent } from '../../../core/forms/form-field.component';
import type {
  DisposeAssetPreviewDto,
  DisposeJournalPreviewLineDto,
  FixedAssetDetailDto,
  FixedAssetListItemDto,
} from '../../../core/fixed-assets/fixed-asset.model';
import { FixedAssetStatus } from '../../../core/fixed-assets/fixed-asset.model';
import { authHasFixedAssetsDisposalCreatePermission } from '../../../core/fixed-assets/fixed-assets-permissions';
import { FixedAssetsService } from '../../../core/fixed-assets/fixed-assets.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountLookupDto } from '../../../core/models/account.model';
import {
  canDisposeFixedAsset,
  fixedAssetIcon,
  fixedAssetStatusBadgeClass,
  fixedAssetStatusLabelKey,
  localizedName,
} from '../fixed-assets.util';

type DisposalType = 'sale' | 'scrap' | 'writeoff';

@Component({
  selector: 'app-dispose-asset',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldComponent, RouterLink,
    AppDateInputComponent,
  ],
  templateUrl: './dispose-asset.component.html',
  styleUrl: './dispose-asset.component.scss',
})
export class DisposeAssetComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(FixedAssetsService);
  private readonly accountsApi = inject(AccountsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly detail = signal<FixedAssetDetailDto | null>(null);
  protected readonly preview = signal<DisposeAssetPreviewDto | null>(null);
  protected readonly accounts = signal<AccountLookupDto[]>([]);
  protected readonly assetSearch = signal('');
  protected readonly searchResults = signal<FixedAssetListItemDto[]>([]);
  protected readonly searchOpen = signal(false);

  protected readonly currencySuffixLabel = computed(() => this.currencyFormat.defaultCurrencyLabel());
  protected readonly isSaleType = computed(() => this.form.controls.disposalType.value === 'sale');

  protected readonly statusLabel = fixedAssetStatusLabelKey;
  protected readonly statusClass = fixedAssetStatusBadgeClass;

  private readonly assetSearch$ = new Subject<string>();
  private readonly previewRefresh$ = new Subject<void>();

  protected readonly form = this.fb.nonNullable.group({
    disposalDate: [new Date().toISOString().slice(0, 10), Validators.required],
    disposalType: ['sale' as DisposalType, Validators.required],
    disposalAmount: [0, [Validators.required, Validators.min(0)]],
    proceedsAccountPublicId: [''],
    notes: [''],
  });

  constructor() {
    effect(() => {
      if (!this.hasPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fixedAssets.common.noPermission'), 'dispose-asset-perm-0');
      }
    });

    this.accountsApi
      .lookup(true, false)
      .pipe(catchError(() => of([] as AccountLookupDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.accounts.set(list));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const pid = params.get('publicId') ?? '';
      if (pid) this.loadAsset(pid);
    });

    this.assetSearch$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((term) => {
          const q = term.trim();
          if (q.length < 2) return of([] as FixedAssetListItemDto[]);
          return this.api
            .listPaged({
              pageNumber: 1,
              pageSize: 12,
              search: q,
              status: FixedAssetStatus.Active,
            })
            .pipe(
              map((result) => result.items ?? []),
              catchError(() => of([] as FixedAssetListItemDto[])),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => {
        this.searchResults.set(items);
        this.searchOpen.set(items.length > 0);
      });

    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.queuePreviewRefresh());

    this.previewRefresh$
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.loadPreview());
  }

  protected hasPermission(): boolean {
    return authHasFixedAssetsDisposalCreatePermission(this.auth);
  }

  protected canDispose(): boolean {
    const d = this.detail();
    return !!d && canDisposeFixedAsset(d.status) && this.hasPermission();
  }

  protected displayName(d: FixedAssetDetailDto): string {
    return localizedName(this.i18n, d.nameAr, d.nameEn);
  }

  protected assetIcon(d: FixedAssetDetailDto): string {
    return fixedAssetIcon(d);
  }

  protected locationLabel(d: FixedAssetDetailDto): string {
    const branch = this.i18n.lang() === 'en' ? d.branchNameEn : d.branchNameAr;
    const cc = this.i18n.lang() === 'en' ? d.costCenterNameEn : d.costCenterNameAr;
    return cc ? `${branch} — ${cc}` : branch;
  }

  protected accountLabel(a: AccountLookupDto): string {
    return this.i18n.lang() === 'en' ? `${a.code} — ${a.nameEn || a.nameAr}` : `${a.code} — ${a.nameAr || a.nameEn}`;
  }

  protected assetRowName(row: FixedAssetListItemDto): string {
    return localizedName(this.i18n, row.nameAr, row.nameEn);
  }

  protected formatMoney(v: number): string {
    return this.currencyFormat.format(v);
  }

  protected journalAccountName(line: DisposeJournalPreviewLineDto): string {
    return this.i18n.lang() === 'en' ? line.accountNameEn || line.accountNameAr : line.accountNameAr || line.accountNameEn;
  }

  protected journalTotalDebit(p: DisposeAssetPreviewDto): number {
    return p.lines.reduce((sum, line) => sum + line.debit, 0);
  }

  protected journalTotalCredit(p: DisposeAssetPreviewDto): number {
    return p.lines.reduce((sum, line) => sum + line.credit, 0);
  }

  protected gainLossLabel(value: number): string {
    const formatted = this.formatMoney(Math.abs(value));
    if (value > 0) return `+${formatted}`;
    if (value < 0) return `-${formatted}`;
    return formatted;
  }

  protected policyAlertText(remainingMonths: number): string {
    const years = Math.max(1, Math.round(remainingMonths / 12));
    return this.i18n.translate('fixedAssets.disposeAsset.policyAlert', { years: String(years) });
  }

  protected onAssetSearch(value: string): void {
    this.assetSearch.set(value);
    this.assetSearch$.next(value);
  }

  protected selectAsset(publicId: string): void {
    this.searchOpen.set(false);
    this.assetSearch.set('');
    void this.router.navigate(['/app/fixed-assets/register', publicId, 'dispose']);
  }

  protected onDisposalTypeChange(): void {
    const type = this.form.controls.disposalType.value;
    if (type === 'sale') {
      this.form.controls.disposalAmount.setValidators([Validators.required, Validators.min(0.01)]);
    } else {
      this.form.patchValue({ disposalAmount: 0, proceedsAccountPublicId: '' });
      this.form.controls.disposalAmount.setValidators([Validators.required, Validators.min(0)]);
    }
    this.form.controls.disposalAmount.updateValueAndValidity({ emitEvent: false });
    this.queuePreviewRefresh();
  }

  protected cancel(): void {
    const pid = this.route.snapshot.paramMap.get('publicId');
    void this.router.navigate(pid ? ['/app/fixed-assets/register', pid] : ['/app/fixed-assets/register']);
  }

  protected submit(): void {
    const d = this.detail();
    if (!d || !this.canDispose() || this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const typeLabel = this.i18n.translate(
      raw.disposalType === 'sale'
        ? 'fixedAssets.disposeAsset.typeSale'
        : raw.disposalType === 'scrap'
          ? 'fixedAssets.disposeAsset.typeScrap'
          : 'fixedAssets.disposeAsset.typeWriteOff',
    );
    this.saving.set(true);
    this.api
      .dispose(d.publicId, {
        disposalDate: raw.disposalDate,
        disposalAmount: raw.disposalType === 'sale' ? raw.disposalAmount : 0,
        proceedsAccountPublicId: raw.disposalType === 'sale' ? raw.proceedsAccountPublicId?.trim() || null : null,
        reason: typeLabel,
        notes: raw.notes?.trim() || null,
        rowVersion: d.rowVersion,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigate(['/app/fixed-assets/register', d.publicId]),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadAsset(publicId: string): void {
    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.detail.set(d);
          this.preview.set(null);
          this.queuePreviewRefresh();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private queuePreviewRefresh(): void {
    this.previewRefresh$.next();
  }

  private loadPreview(): void {
    const d = this.detail();
    if (!d || !this.form.controls.disposalDate.valid) return;
    const raw = this.form.getRawValue();
    const amount = raw.disposalType === 'sale' ? raw.disposalAmount : 0;
    this.previewLoading.set(true);
    this.api
      .previewDispose(
        d.publicId,
        raw.disposalDate,
        amount,
        raw.disposalType === 'sale' ? raw.proceedsAccountPublicId?.trim() || null : null,
      )
      .pipe(finalize(() => this.previewLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => this.preview.set(p),
        error: () => this.preview.set(null),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) return err.message;
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('fixedAssets.common.noPermission');
    }
    return this.i18n.translate('fixedAssets.common.actionError');
  }
}
