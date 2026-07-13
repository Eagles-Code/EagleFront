import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AppLoadingComponent } from '../../../feedback/app-loading/app-loading.component';
import { AppNoPermissionComponent } from '../../../feedback/app-no-permission/app-no-permission.component';
import { AppPageHeaderComponent } from '../../app-page-header/app-page-header.component';
import { AppPageBannerComponent } from '../app-page-banner/app-page-banner.component';

@Component({
  selector: 'app-details-page',
  imports: [
    AppPageHeaderComponent,
    AppPageBannerComponent,
    AppLoadingComponent,
    AppNoPermissionComponent,
  ],
  template: `
    <div class="app-crud-page app-details-page">
      @if (noPermission()) {
        <app-no-permission [title]="permissionTitle()" [description]="permissionDescription()" />
      } @else {
        <app-page-header [title]="title()" [description]="description()">
          <ng-container pageBreadcrumb>
            <ng-content select="[pageBreadcrumb]" />
          </ng-container>
          <div pageActions class="app-details-page__actions">
            <div class="app-details-page__status">
              <ng-content select="[detailStatus]" />
            </div>
            <ng-content select="[pageActions]" />
          </div>
        </app-page-header>

        @if (error()) {
          <app-page-banner severity="error">{{ error() }}</app-page-banner>
        }

        @if (loading()) {
          <app-loading [message]="loadingMessage()" />
        } @else {
          <div class="app-details-page__body">
            <ng-content />
          </div>
        }
      }
    </div>
  `,
  styleUrl: './app-details-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-details-page-host',
  },
})
export class AppDetailsPageComponent {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly noPermission = input(false);
  readonly permissionTitle = input('Access denied');
  readonly permissionDescription = input<string | null>(null);
  readonly loadingMessage = input<string | null>(null);
}
