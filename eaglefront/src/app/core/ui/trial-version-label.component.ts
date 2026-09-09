import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-trial-version-label',
  imports: [TranslatePipe],
  templateUrl: './trial-version-label.component.html',
  styleUrl: './trial-version-label.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrialVersionLabelComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly show = environment.trialVersion;
}
