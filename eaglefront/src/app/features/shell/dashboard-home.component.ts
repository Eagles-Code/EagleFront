import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { CurrentUser } from '../../core/models/identity.model';

@Component({
  selector: 'app-dashboard-home',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './dashboard-home.component.html',
  styleUrl: './dashboard-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardHomeComponent {
  protected readonly user = inject(AuthService).user;

  protected branchMeta(u: CurrentUser): Record<string, string | number> {
    return { branchId: u.branchId, permCount: u.permissions.length };
  }
}
