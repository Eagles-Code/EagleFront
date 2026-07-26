import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-online-users-bar',
  imports: [TranslatePipe],
  templateUrl: './online-users-bar.component.html',
  styleUrl: './online-users-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnlineUsersBarComponent {
  readonly onlineCount = input.required<number>();
  readonly barClick = output<void>();
}
