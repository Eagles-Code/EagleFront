import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  MasterDataImportCommitTrackerService,
  type MasterDataImportCommitJob,
} from '../../../core/master-data-imports/master-data-import-commit-tracker.service';

@Component({
  selector: 'app-master-data-import-commit-float',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './master-data-import-commit-float.component.html',
  styleUrl: './master-data-import-commit-float.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MasterDataImportCommitFloatComponent {
  protected readonly tracker = inject(MasterDataImportCommitTrackerService);
  protected readonly i18n = inject(I18nService);

  protected jobMessage(job: MasterDataImportCommitJob): string {
    return this.tracker.jobMessage(job);
  }

  protected reviewPath(job: MasterDataImportCommitJob): string {
    return this.tracker.reviewPath(job);
  }

  protected dismiss(job: MasterDataImportCommitJob, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.tracker.dismissJob(job.batchPublicId);
  }
}
