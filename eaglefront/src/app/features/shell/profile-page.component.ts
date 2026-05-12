import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import type { CurrentUser } from '../../core/models/identity.model';

@Component({
  selector: 'app-profile-page',
  imports: [TranslatePipe],
  templateUrl: './profile-page.component.html',
  styleUrl: './profile-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePageComponent {
  private readonly i18n = inject(I18nService);
  protected readonly user = inject(AuthService).user;

  protected displayName(u: CurrentUser): string {
    return this.i18n.lang() === 'en' ? u.fullNameEn : u.fullNameAr;
  }

  protected initials(u: CurrentUser): string {
    const name = this.displayName(u).trim();
    if (!name) {
      return '?';
    }
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return parts[0]!.slice(0, 2).toUpperCase();
    }
    return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
  }
}
