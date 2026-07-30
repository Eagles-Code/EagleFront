import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, catchError, concatMap, finalize, from, map, of, switchMap, toArray } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  TeardownLineDestination,
  TeardownLineStatus,
  TeardownReinstallSourceType,
  type TeardownLineDestinationValue,
  type TeardownOrderDetailDto,
  type TeardownOrderLineDto,
  type TeardownReinstallSourceTypeValue,
} from '../../../core/mro/teardown-order.model';
import {
  authHasTeardownOrderApprovePermission,
  authHasTeardownOrderEditPermission,
  authHasTeardownOrderViewPermission,
} from '../../../core/mro/teardown-order-permissions';
import { resolveTeardownOrderError } from '../../../core/mro/teardown-order-error.util';
import { TeardownOrdersService } from '../../../core/mro/teardown-orders.service';
import { ProductsService } from '../../../core/products/products.service';
import {
  TEARDOWN_LINE_DESTINATION_ALLOCATE_OPTIONS,
  formatTeardownDate,
  teardownLineDestinationLabel,
  teardownLineStatusBadgeClass,
  teardownLineStatusLabel,
  teardownOrderCanAllocateOrReinstall,
  teardownOrderCanClose,
  teardownOrderCanConfirm,
  teardownOrderCanEditDraft,
  teardownOrderReasonLabel,
  teardownOrderStatusBadgeClass,
  teardownOrderStatusLabel,
} from '../teardown-order.util';

interface EnrichedLine extends TeardownOrderLineDto {
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  requiresSerial: boolean;
}

@Component({
  selector: 'app-teardown-order-detail',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './teardown-order-detail.component.html',
  styleUrls: ['./teardown-order-detail.component.scss', '../_mro-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeardownOrderDetailComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly api = inject(TeardownOrdersService);
  private readonly productsApi = inject(ProductsService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly TeardownLineStatus = TeardownLineStatus;
  protected readonly allocateDestinations = TEARDOWN_LINE_DESTINATION_ALLOCATE_OPTIONS;
  protected readonly reinstallSources = [
    TeardownReinstallSourceType.SameSerialReturned,
    TeardownReinstallSourceType.StockSubstitute,
    TeardownReinstallSourceType.NewPurchase,
  ] as const;

  protected readonly loading = signal(true);
  protected readonly acting = signal(false);
  protected readonly detail = signal<TeardownOrderDetailDto | null>(null);
  protected readonly lines = signal<EnrichedLine[]>([]);
  protected readonly allocateLineId = signal<string | null>(null);
  protected readonly reinstallLineId = signal<string | null>(null);

  protected readonly allocateForm = this.fb.nonNullable.group({
    destination: [TeardownLineDestination.AllocatedToProduction as TeardownLineDestinationValue, Validators.required],
    destinationReferencePublicId: ['', Validators.required],
  });

  protected readonly reinstallForm = this.fb.nonNullable.group({
    reinstallSourceType: [
      TeardownReinstallSourceType.SameSerialReturned as TeardownReinstallSourceTypeValue,
      Validators.required,
    ],
    reinstallSerialNumber: [''],
  });

  protected readonly canConfirm = computed(() => {
    const d = this.detail();
    return d ? teardownOrderCanConfirm(d.status) : false;
  });

  protected readonly canClose = computed(() => {
    const d = this.detail();
    return d ? teardownOrderCanClose(d.status) : false;
  });

  protected readonly canEditDraft = computed(() => {
    const d = this.detail();
    return d ? teardownOrderCanEditDraft(d.status) : false;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('teardownOrderDetail.noPermission'), 'teardown-order-detail-perm-0');
      }
    });

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const publicId = params.get('publicId');
          if (!publicId) return EMPTY;
          this.loading.set(true);
          return this.api.getByPublicId(publicId).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (detail) => {
          this.detail.set(detail);
          this.lines.set(
            detail.lines.map((line) => ({
              ...line,
              productCode: line.componentProductPublicId.slice(0, 8),
              productNameAr: line.componentProductPublicId,
              productNameEn: line.componentProductPublicId,
              requiresSerial: false,
            })),
          );
          this.enrichLines(detail.lines);
        },
        error: (err) => {
          this.detail.set(null);
          this.error.set(resolveTeardownOrderError(err, this.i18n));
        },
      });
  }

  protected hasViewPermission(): boolean {
    return authHasTeardownOrderViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasTeardownOrderEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasTeardownOrderApprovePermission(this.auth);
  }

  protected statusLabel(status: TeardownOrderDetailDto['status']): string {
    return teardownOrderStatusLabel(this.i18n, status);
  }

  protected statusClass(status: TeardownOrderDetailDto['status']): string {
    return teardownOrderStatusBadgeClass(status);
  }

  protected reasonLabel(reason: TeardownOrderDetailDto['reason']): string {
    return teardownOrderReasonLabel(this.i18n, reason);
  }

  protected lineStatusLabel(status: TeardownOrderLineDto['lineStatus']): string {
    return teardownLineStatusLabel(this.i18n, status);
  }

  protected lineStatusClass(status: TeardownOrderLineDto['lineStatus']): string {
    return teardownLineStatusBadgeClass(status);
  }

  protected destinationLabel(destination: TeardownLineDestinationValue): string {
    return teardownLineDestinationLabel(this.i18n, destination);
  }

  protected reinstallSourceLabel(source: TeardownReinstallSourceTypeValue): string {
    return this.i18n.translate(`teardownOrderDetail.reinstallSource.${source}`);
  }

  protected formatDate(dateLike?: string | null): string {
    return formatTeardownDate(this.i18n, dateLike);
  }

  protected localizedName(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en || ar : ar || en;
  }

  protected canLineAllocate(line: TeardownOrderLineDto): boolean {
    const d = this.detail();
    return (
      !!d &&
      teardownOrderCanAllocateOrReinstall(d.status) &&
      line.lineStatus === TeardownLineStatus.Removed &&
      this.hasEditPermission()
    );
  }

  protected canLineReinstall(line: TeardownOrderLineDto): boolean {
    const d = this.detail();
    return (
      !!d &&
      teardownOrderCanAllocateOrReinstall(d.status) &&
      line.lineStatus !== TeardownLineStatus.Allocated &&
      line.lineStatus !== TeardownLineStatus.Reinstalled &&
      this.hasEditPermission()
    );
  }

  protected openAllocate(line: EnrichedLine): void {
    this.allocateLineId.set(line.publicId);
    this.allocateForm.reset({
      destination: TeardownLineDestination.AllocatedToProduction,
      destinationReferencePublicId: '',
    });
  }

  protected openReinstall(line: EnrichedLine): void {
    this.reinstallLineId.set(line.publicId);
    this.reinstallForm.reset({
      reinstallSourceType: TeardownReinstallSourceType.SameSerialReturned,
      reinstallSerialNumber: line.removedSerialNumber ?? '',
    });
  }

  protected closeDialogs(): void {
    this.allocateLineId.set(null);
    this.reinstallLineId.set(null);
  }

  protected confirmOrder(): void {
    const d = this.detail();
    if (!d || !this.hasApprovePermission()) return;
    const missingPartSerial = this.lines().some(
      (line) => line.requiresSerial && !(line.removedSerialNumber ?? '').trim(),
    );
    if (missingPartSerial) {
      this.error.set(this.i18n.translate('teardownOrderDetail.confirmPartSerialMissing'));
      return;
    }
    this.runAction(() => this.api.confirm(d.publicId), 'teardownOrderDetail.confirmSuccess');
  }

  protected closeOrder(): void {
    const d = this.detail();
    if (!d || !this.hasApprovePermission()) return;
    this.acting.set(true);
    this.api
      .close(d.publicId)
      .pipe(finalize(() => this.acting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('teardownOrderDetail.closeSuccess'));
          this.reload(d.publicId);
        },
        error: (err) => this.error.set(resolveTeardownOrderError(err, this.i18n)),
      });
  }

  protected submitAllocate(): void {
    const d = this.detail();
    const lineId = this.allocateLineId();
    if (!d || !lineId || this.allocateForm.invalid) return;
    const v = this.allocateForm.getRawValue();
    this.acting.set(true);
    this.api
      .allocateLine(d.publicId, lineId, {
        destination: +v.destination as TeardownLineDestinationValue,
        destinationReferencePublicId: v.destinationReferencePublicId.trim(),
      })
      .pipe(finalize(() => this.acting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('teardownOrderDetail.allocateSuccess'));
          this.closeDialogs();
          this.reload(d.publicId);
        },
        error: (err) => this.error.set(resolveTeardownOrderError(err, this.i18n)),
      });
  }

  protected submitReinstall(): void {
    const d = this.detail();
    const lineId = this.reinstallLineId();
    if (!d || !lineId || this.reinstallForm.invalid) return;
    const v = this.reinstallForm.getRawValue();
    this.acting.set(true);
    this.api
      .reinstallLine(d.publicId, lineId, {
        reinstallSourceType: +v.reinstallSourceType as TeardownReinstallSourceTypeValue,
        reinstallSerialNumber: v.reinstallSerialNumber.trim() || null,
      })
      .pipe(finalize(() => this.acting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('teardownOrderDetail.reinstallSuccess'));
          this.closeDialogs();
          this.reload(d.publicId);
        },
        error: (err) => this.error.set(resolveTeardownOrderError(err, this.i18n)),
      });
  }

  protected editDraft(): void {
    const d = this.detail();
    if (!d) return;
    void this.router.navigate(['/app/mro/teardown-orders', d.publicId, 'edit']);
  }

  private runAction(
    action: () => ReturnType<TeardownOrdersService['confirm']>,
    successKey: string,
  ): void {
    this.acting.set(true);
    action()
      .pipe(finalize(() => this.acting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate(successKey));
          const id = this.detail()?.publicId;
          if (id) this.reload(id);
        },
        error: (err) => this.error.set(resolveTeardownOrderError(err, this.i18n)),
      });
  }

  private reload(publicId: string): void {
    this.api
      .getByPublicId(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.detail.set(detail);
          this.lines.set(
            detail.lines.map((line) => ({
              ...line,
              productCode: line.componentProductPublicId.slice(0, 8),
              productNameAr: line.componentProductPublicId,
              productNameEn: line.componentProductPublicId,
              requiresSerial: false,
            })),
          );
          this.enrichLines(detail.lines);
        },
        error: (err) => this.error.set(resolveTeardownOrderError(err, this.i18n)),
      });
  }

  private enrichLines(lines: TeardownOrderLineDto[]): void {
    const unique = [...new Set(lines.map((l) => l.componentProductPublicId))];
    from(unique)
      .pipe(
        concatMap((id) =>
          this.productsApi.getByPublicId(id).pipe(
            map((p) => ({ id, p })),
            catchError(() => of(null)),
          ),
        ),
        toArray(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((results) => {
        const byId = new Map(results.filter(Boolean).map((r) => [r!.id, r!.p]));
        this.lines.update((current) =>
          current.map((line) => {
            const p = byId.get(line.componentProductPublicId);
            if (!p) return line;
            return {
              ...line,
              productCode: p.code,
              productNameAr: p.nameAr,
              productNameEn: p.nameEn,
              requiresSerial: p.hasSerial,
            };
          }),
        );
      });
  }
}
