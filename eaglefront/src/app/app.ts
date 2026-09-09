import { isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, afterNextRender, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { I18nService } from './core/i18n/i18n.service';
import { AppearanceService } from './core/theme/appearance.service';
import { TrialVersionLabelComponent } from './core/ui/trial-version-label.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, TrialVersionLabelComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly appearance = inject(AppearanceService);
  private readonly platformId = inject(PLATFORM_ID);

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.appearance.applyStored();
      this.i18n.applyStoredLocale();
      this.auth.hydrateFromStorage();
    }
    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }
      if (this.auth.hasAccessToken()) {
        this.auth.loadCurrentUser().subscribe();
      }
    });
  }
}
