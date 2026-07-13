import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AppLoadingComponent } from '../../../feedback/app-loading/app-loading.component';
import { AppNoPermissionComponent } from '../../../feedback/app-no-permission/app-no-permission.component';
import { AppPageHeaderComponent } from '../../app-page-header/app-page-header.component';
import { AppToolbarComponent } from '../../app-toolbar/app-toolbar.component';
import { AppPageBannerComponent } from '../app-page-banner/app-page-banner.component';

@Component({
  selector: 'app-audit-page',
  imports: [
    AppPageHeaderComponent,
    AppToolbarComponent,
    AppPageBannerComponent,
    AppLoadingComponent,
    AppNoPermissionComponent,
  ],
  template: `
    <div class="app-crud-page app-audit-page">
      @if (noPermission()) {
        <app-no-permission [title]="permissionTitle()" [description]="permissionDescription()" />
      } @else {
        <app-page-header [title]="title()" [description]="description()">
          <ng-container pageBreadcrumb>
            <ng-content select="[pageBreadcrumb]" />
          </ng-container>
          <ng-container pageActions>
            <ng-content select="[pageActions]" />
          </ng-container>
        </app-page-header>

        @if (error()) {
          <app-page-banner severity="error">{{ error() }}</app-page-banner>
        }

        <app-toolbar>
          <div toolbarStart class="app-audit-page__filters">
            <ng-content select="[auditFilters]" />
          </div>
          <div toolbarEnd>
            <ng-content select="[auditToolbarEnd]" />
          </div>
        </app-toolbar>

        <div class="app-audit-page__body">
          @if (loading() && showLoadingOverlay()) {
            <app-loading [message]="loadingMessage()" />
          }
          <div class="app-audit-page__surface">
            <ng-content />
          </div>
        </div>
      }
    </div>
  `,
  styleUrl: './app-audit-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-audit-page-host',
  },
})
export class AppAuditPageComponent {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly noPermission = input(false);
  readonly permissionTitle = input('Access denied');
  readonly permissionDescription = input<string | null>(null);
  readonly loadingMessage = input<string | null>(null);
  readonly showLoadingOverlay = input(false);
}
