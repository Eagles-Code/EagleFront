import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { CdkDragDrop, DragDropModule, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CrmOpportunitiesService } from '../../../../core/crm/crm-opportunities.service';
import type { OpportunityListItemDto, PipelineBoardStageDto } from '../../../../core/crm/crm-opportunity.model';
import { OpportunityStatus } from '../../../../core/crm/crm-opportunity.model';
import { CRM_OPPORTUNITY_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  SalesRepresentativesService,
  type SalesRepresentativeListItemDto,
} from '../../../../core/sales/sales-representatives.service';
import { crmDisplayName, formatCrmMoney, opportunityStatusLabel } from '../../crm.util';

interface BoardColumn extends PipelineBoardStageDto {
  connectedTo: string[];
}

@Component({
  selector: 'app-pipeline-board',
  imports: [TranslatePipe, DragDropModule, RouterLink],
  templateUrl: './pipeline-board.component.html',
  styleUrl: './pipeline-board.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PipelineBoardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly opportunitiesApi = inject(CrmOpportunitiesService);
  private readonly router = inject(Router);
  private readonly repsApi = inject(SalesRepresentativesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ownerFilter = signal<string>('all');
  protected readonly reps = signal<SalesRepresentativeListItemDto[]>([]);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly columns = signal<BoardColumn[]>([]);
  private boardSnapshot: BoardColumn[] = [];

  protected readonly lang = computed(() => this.i18n.lang());

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('crm.pipeline.noPermission'), 'pipeline-board-perm-0');
      }
    });

    afterNextRender(() => this.loadBoard());
    this.repsApi
      .list(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.reps.set(items), error: () => this.reps.set([]) });
  }

  protected hasCreatePermission(): boolean {
    return this.can(CRM_OPPORTUNITY_PERMISSIONS.create);
  }

  protected onFilterChange(): void {
    this.loadBoard();
  }

  protected hasViewPermission(): boolean {
    return this.can(CRM_OPPORTUNITY_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return this.can(CRM_OPPORTUNITY_PERMISSIONS.edit);
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
  }

  protected stageTitle(col: BoardColumn): string {
    return this.lang() === 'ar' ? col.nameAr || col.nameEn : col.nameEn || col.nameAr;
  }

  protected money(value: number): string {
    return formatCrmMoney(value, this.lang());
  }

  protected statusLabel(status: number): string {
    return opportunityStatusLabel(status, this.i18n);
  }

  protected partnerLabel(card: OpportunityListItemDto): string {
    return crmDisplayName({ nameAr: card.partnerNameAr, nameEn: card.partnerNameEn }, this.lang());
  }

  protected columnId(col: BoardColumn): string {
    return col.pipelineStagePublicId;
  }

  protected openOpportunity(row: OpportunityListItemDto): void {
    void this.router.navigate(['/app/crm/opportunities', row.publicId]);
  }

  protected drop(event: CdkDragDrop<OpportunityListItemDto[]>, targetStageId: string): void {
    if (!this.hasEditPermission()) {
      return;
    }
    const cols = this.columns();
    const sourceCol = cols.find((c) => c.opportunities === event.previousContainer.data);
    const targetCol = cols.find((c) => c.pipelineStagePublicId === targetStageId);
    if (!sourceCol || !targetCol) {
      return;
    }

    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
      this.columns.set([...cols]);
      return;
    }

    this.boardSnapshot = this.cloneBoard(cols);

    transferArrayItem(
      event.previousContainer.data,
      event.container.data,
      event.previousIndex,
      event.currentIndex,
    );
    this.columns.set([...cols]);

    const moved = targetCol.opportunities[event.currentIndex];
    if (!moved) {
      return;
    }

    this.saving.set(true);
    this.opportunitiesApi
      .changeStage(moved.publicId, {
        pipelineStagePublicId: targetStageId,
        probability: targetCol.probabilityDefault,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          moved.pipelineStagePublicId = targetStageId;
          moved.pipelineStageNameEn = targetCol.nameEn;
          moved.probability = targetCol.probabilityDefault;
        },
        error: (err: unknown) => {
          this.columns.set(this.boardSnapshot);
          this.error.set(this.resolveError(err));
        },
      });
  }

  protected refresh(): void {
    this.loadBoard();
  }

  private loadBoard(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loading.set(true);
    this.opportunitiesApi
      .getBoard({
        status: OpportunityStatus.Open,
        ownerSalesRepresentativePublicId: this.ownerFilter() === 'all' ? null : this.ownerFilter(),
      })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (board) => {
          const ids = board.stages.map((s) => s.pipelineStagePublicId);
          const cols: BoardColumn[] = board.stages.map((s) => ({
            ...s,
            connectedTo: ids.filter((id) => id !== s.pipelineStagePublicId),
          }));
          this.columns.set(cols);
          this.boardSnapshot = this.cloneBoard(cols);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private cloneBoard(cols: BoardColumn[]): BoardColumn[] {
    return cols.map((c) => ({
      ...c,
      opportunities: c.opportunities.map((o) => ({ ...o })),
      connectedTo: [...c.connectedTo],
    }));
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('crm.pipeline.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
