import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { AppLoadingComponent } from '../../../feedback/app-loading/app-loading.component';
import { AppNoPermissionComponent } from '../../../feedback/app-no-permission/app-no-permission.component';
import { AppButtonComponent } from '../../../forms/app-button/app-button.component';
import { AppPageHeaderComponent } from '../../app-page-header/app-page-header.component';
import { AppPageBannerComponent } from '../app-page-banner/app-page-banner.component';

@Component({
  selector: 'app-form-page',
  imports: [
    AppPageHeaderComponent,
    AppPageBannerComponent,
    AppLoadingComponent,
    AppNoPermissionComponent,
    AppButtonComponent,
  ],
  template: `
    <div class="app-crud-page app-form-page">
      @if (noPermission()) {
        <app-no-permission [title]="permissionTitle()" [description]="permissionDescription()" />
      } @else {
        <app-page-header [title]="title()" [description]="description()">
          <ng-container pageBreadcrumb>
            <ng-content select="[pageBreadcrumb]" />
          </ng-container>
          <div pageActions class="app-form-page__actions">
            <ng-content select="[pageActions]" />
            @if (showDefaultActions()) {
              <app-button
                [label]="cancelLabel()"
                variant="outlined"
                [disabled]="saving()"
                (clicked)="cancel.emit()"
              />
              <app-button
                [label]="saveLabel()"
                icon="pi pi-save"
                [disabled]="saveDisabled() || saving()"
                [loading]="saving()"
                (clicked)="save.emit()"
              />
            }
          </div>
        </app-page-header>

        @if (error()) {
          <app-page-banner severity="error">{{ error() }}</app-page-banner>
        }
        @if (success()) {
          <app-page-banner severity="ok">{{ success() }}</app-page-banner>
        }

        @if (loading()) {
          <app-loading [message]="loadingMessage()" />
        } @else {
          <div class="app-form-page__layout" [class.app-form-page__layout--with-aside]="withAside()">
            <aside class="app-form-page__aside">
              <ng-content select="[formAside]" />
            </aside>
            <main class="app-form-page__main">
              <ng-content />
            </main>
          </div>
        }
      }
    </div>
  `,
  styleUrl: './app-form-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-form-page-host',
  },
})
export class AppFormPageComponent {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly loading = input(false);
  readonly saving = input(false);
  readonly error = input<string | null>(null);
  readonly success = input<string | null>(null);
  readonly noPermission = input(false);
  readonly permissionTitle = input('Access denied');
  readonly permissionDescription = input<string | null>(null);
  readonly loadingMessage = input<string | null>(null);
  readonly showDefaultActions = input(true);
  readonly cancelLabel = input('Cancel');
  readonly saveLabel = input('Save');
  readonly saveDisabled = input(false);
  readonly withAside = input(false);

  readonly cancel = output<void>();
  readonly save = output<void>();
}
