import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '../i18n/translate.pipe';
import { APPEARANCE_PRESETS, type AppearancePresetId } from './appearance-preset.constants';
import { AppearanceService } from './appearance.service';

@Component({
  selector: 'app-theme-gallery',
  imports: [TranslatePipe],
  template: `
    <div class="theme-gallery" role="radiogroup" [attr.aria-label]="'appearance.ariaGroup' | translate">
      @for (item of presets; track item.id) {
        <button
          type="button"
          class="theme-gallery__card"
          [class.theme-gallery__card--active]="preset() === item.id"
          [attr.aria-checked]="preset() === item.id"
          role="radio"
          (click)="select(item.id)"
          (mouseenter)="preview(item.id)"
          (mouseleave)="clearPreview()"
          (focus)="preview(item.id)"
          (blur)="clearPreview()"
        >
          <div
            class="theme-gallery__mock"
            [style.--preview-bg]="item.preview.bg"
            [style.--preview-sidebar]="item.preview.sidebar"
            [style.--preview-surface]="item.preview.surface"
            [style.--preview-primary]="item.preview.primary"
            [style.--preview-on-primary]="item.preview.onPrimary"
            [style.--preview-text]="item.preview.text"
            [style.--preview-muted]="item.preview.muted"
            [style.--preview-accent]="item.preview.accent ?? item.preview.primary"
          >
            <div class="theme-gallery__mock-layout">
              <div class="theme-gallery__mock-sidebar">
                <span></span>
                <span></span>
                <span class="theme-gallery__mock-nav-active"></span>
              </div>
              <div class="theme-gallery__mock-main">
                <div class="theme-gallery__mock-card">
                  <span class="theme-gallery__mock-line"></span>
                  <span class="theme-gallery__mock-line theme-gallery__mock-line--short"></span>
                </div>
                <span class="theme-gallery__mock-btn">{{ 'appearance.previewBtn' | translate }}</span>
                <span class="theme-gallery__mock-chip"></span>
              </div>
            </div>
          </div>
          <div class="theme-gallery__meta">
            <strong>{{ item.labelKey | translate }}</strong>
            <p>{{ item.descKey | translate }}</p>
          </div>
          @if (preset() === item.id) {
            <span class="theme-gallery__check material-symbols-outlined" translate="no">check_circle</span>
          }
        </button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemeGalleryComponent {
  private readonly appearanceSvc = inject(AppearanceService);

  protected readonly presets = APPEARANCE_PRESETS;
  protected readonly preset = this.appearanceSvc.preset;

  protected select(id: AppearancePresetId): void {
    this.appearanceSvc.setPreset(id);
  }

  protected preview(id: AppearancePresetId): void {
    this.appearanceSvc.previewPreset(id);
  }

  protected clearPreview(): void {
    this.appearanceSvc.clearPreview();
  }
}
