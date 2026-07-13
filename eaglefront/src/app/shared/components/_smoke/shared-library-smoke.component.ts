import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Avatar } from 'primeng/avatar';
import {
  AppAccordionComponent,
  AppAuditPageComponent,
  AppAuditTimelineComponent,
  AppAutocompleteComponent,
  AppAvatarComponent,
  AppBreadcrumbComponent,
  AppButtonComponent,
  AppDetailsPageComponent,
  AppCardComponent,
  AppCheckboxComponent,
  AppChipComponent,
  AppColorPickerComponent,
  AppConfirmDialogComponent,
  AppCurrencyInputComponent,
  AppDateRangePickerComponent,
  AppDatepickerComponent,
  AppDeleteDialogComponent,
  AppDialogComponent,
  AppDividerComponent,
  AppDrawerComponent,
  AppDropdownComponent,
  AppEditorComponent,
  AppEmailInputComponent,
  AppEmptyStateComponent,
  AppErrorComponent,
  AppFileUploaderComponent,
  AppFormFieldComponent,
  AppFormPageComponent,
  AppIconButtonComponent,
  AppListPageComponent,
  AppImageUploaderComponent,
  AppInfoCardComponent,
  AppInputMaskComponent,
  AppLabelComponent,
  AppLoadingComponent,
  AppMultiSelectComponent,
  AppNoPermissionComponent,
  AppNotFoundComponent,
  AppNotificationComponent,
  AppNumberInputComponent,
  AppOtpComponent,
  AppPageHeaderComponent,
  AppPaginatorComponent,
  AppPanelComponent,
  AppPasswordComponent,
  AppPhoneInputComponent,
  AppProgressComponent,
  AppRadioGroupComponent,
  AppSearchBoxComponent,
  AppSectionComponent,
  AppSidebarComponent,
  AppSkeletonComponent,
  AppStatisticCardComponent,
  AppStatusBadgeComponent,
  AppStepWizardComponent,
  AppTableComponent,
  AppTabsComponent,
  AppTextInputComponent,
  AppTextareaComponent,
  AppTimelineComponent,
  AppToastComponent,
  AppToggleComponent,
  AppToolbarComponent,
  AppTreeSelectComponent,
  type AppOptionsLoadRequest,
  type AppRemoteOptionsResult,
} from '../index';

interface SmokeMember {
  id: number;
  name: string;
  role: string;
  avatar: string;
}

/**
 * Dev-only compile smoke: imports every shared UI component so Angular
 * template-checks PrimeNG wrappers. Not routed in production UX.
 */
@Component({
  selector: 'app-shared-library-smoke',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    Avatar,
    AppAccordionComponent,
    AppAuditPageComponent,
    AppAuditTimelineComponent,
    AppAutocompleteComponent,
    AppAvatarComponent,
    AppBreadcrumbComponent,
    AppButtonComponent,
    AppDetailsPageComponent,
    AppCardComponent,
    AppCheckboxComponent,
    AppChipComponent,
    AppColorPickerComponent,
    AppConfirmDialogComponent,
    AppCurrencyInputComponent,
    AppDateRangePickerComponent,
    AppDatepickerComponent,
    AppDeleteDialogComponent,
    AppDialogComponent,
    AppDividerComponent,
    AppDrawerComponent,
    AppDropdownComponent,
    AppEditorComponent,
    AppEmailInputComponent,
    AppEmptyStateComponent,
    AppErrorComponent,
    AppFileUploaderComponent,
    AppFormFieldComponent,
    AppFormPageComponent,
    AppIconButtonComponent,
    AppListPageComponent,
    AppImageUploaderComponent,
    AppInfoCardComponent,
    AppInputMaskComponent,
    AppLabelComponent,
    AppLoadingComponent,
    AppMultiSelectComponent,
    AppNoPermissionComponent,
    AppNotFoundComponent,
    AppNotificationComponent,
    AppNumberInputComponent,
    AppOtpComponent,
    AppPageHeaderComponent,
    AppPaginatorComponent,
    AppPanelComponent,
    AppPasswordComponent,
    AppPhoneInputComponent,
    AppProgressComponent,
    AppRadioGroupComponent,
    AppSearchBoxComponent,
    AppSectionComponent,
    AppSidebarComponent,
    AppSkeletonComponent,
    AppStatisticCardComponent,
    AppStatusBadgeComponent,
    AppStepWizardComponent,
    AppTableComponent,
    AppTabsComponent,
    AppTextInputComponent,
    AppTextareaComponent,
    AppTimelineComponent,
    AppToastComponent,
    AppToggleComponent,
    AppToolbarComponent,
    AppTreeSelectComponent,
  ],
  template: `
    <app-button label="Ok" />
    <app-icon-button icon="pi pi-check" ariaLabel="Ok" />
    <app-label text="Label" />
    <app-chip label="Chip" />
    <app-avatar label="A" />
    <app-status-badge label="Active" severity="success" />
    <app-skeleton width="4rem" height="1rem" />
    <app-progress [value]="40" />
    <app-divider />
    <app-search-box />

    <!-- Signal binding sample -->
    <app-text-input [(value)]="signalText" placeholder="Signal text" prefixIcon="pi pi-user" />

    <!-- Universal control inventory -->
    <app-textarea />
    <app-number-input />
    <app-currency-input currency="SAR" />
    <app-password />
    <app-email-input />
    <app-phone-input />
    <app-datepicker />
    <app-date-range-picker />
    <app-dropdown [options]="[]" />
    <app-multi-select [options]="[]" />
    <app-tree-select [options]="[]" />
    <app-checkbox label="Agree" />
    <app-radio-group [options]="radioOptions" />
    <app-toggle label="Enabled" />
    <app-color-picker />
    <app-editor />
    <app-otp />
    <app-input-mask mask="999-999" />
    <app-image-uploader />
    <app-file-uploader />

    <!-- Async autocomplete + custom item template -->
    <app-autocomplete
      [optionsLoader]="memberLoader"
      optionLabel="name"
      placeholder="Search team members..."
    >
      <ng-template let-member #item>
        <div class="flex items-center gap-3 py-1">
          <p-avatar [label]="member.avatar" shape="circle" />
          <div class="flex flex-col">
            <span>{{ member.name }}</span>
            <span class="text-xs">{{ member.role }}</span>
          </div>
        </div>
      </ng-template>
    </app-autocomplete>

    <!-- Reactive Forms CVA sample -->
    <form [formGroup]="smokeForm">
      <app-form-field [control]="smokeForm.controls.name" label="forms.validation.required" inputId="smoke-name">
        <app-text-input formControlName="name" inputId="smoke-name" />
      </app-form-field>
      <app-checkbox formControlName="agree" label="Agree" />
      <app-toggle formControlName="active" />
      <app-dropdown formControlName="role" [options]="roleOptions" />
      <app-number-input formControlName="amount" [loading]="true" />
      <app-text-input formControlName="readonlyDemo" [readonly]="true" />
      <app-password formControlName="secret" [disabled]="true" />
    </form>

    <app-form-field [control]="smokeControl" label="forms.validation.required">
      <app-email-input [control]="smokeControl" />
    </app-form-field>

    <app-card title="Card" />
    <app-page-header title="Page" />
    <app-list-page title="List" />
    <app-form-page title="Form" />
    <app-details-page title="Details" />
    <app-audit-page title="Audit" />
    <app-toolbar />
    <app-section title="Section" />
    <app-panel header="Panel" />
    <app-accordion />
    <app-breadcrumb [items]="[]" />
    <app-tabs [tabs]="[]" />
    <app-sidebar />
    <app-drawer />
    <app-step-wizard [steps]="[]" />
    <app-table
      [value]="[]"
      [columns]="smokeTableColumns"
      [lazy]="false"
      [paginator]="false"
      [showColumnToggle]="false"
      [showGlobalFilter]="false"
      [showClearFilters]="false"
      [showSkeleton]="false"
      emptyTitle="Smoke empty"
    />
    <app-paginator [totalRecords]="0" />
    <app-statistic-card label="Stat" value="1" />
    <app-info-card title="Info" body="Body" />
    <app-timeline [events]="[]" />
    <app-audit-timeline [events]="[]" />
    <app-dialog />
    <app-confirm-dialog message="Confirm?" />
    <app-delete-dialog entityLabel="Item" />
    <app-empty-state title="Empty" />
    <app-no-permission title="Denied" />
    <app-loading />
    <app-error title="Error" />
    <app-not-found title="Missing" />
    <app-toast />
    <app-notification title="Note" />
  `,
})
export class SharedLibrarySmokeComponent {
  readonly smokeControl = new FormControl('');
  readonly signalText = signal('');

  readonly smokeForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    agree: new FormControl(false, { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
    role: new FormControl<string | null>(null),
    amount: new FormControl<number | null>(null),
    readonlyDemo: new FormControl({ value: 'locked', disabled: false }, { nonNullable: true }),
    secret: new FormControl({ value: '', disabled: true }, { nonNullable: true }),
  });

  readonly roleOptions = [
    { label: 'Admin', value: 'admin' },
    { label: 'User', value: 'user' },
  ];

  readonly radioOptions = [
    { label: 'One', value: '1' },
    { label: 'Two', value: '2' },
  ];

  private readonly teamMembers: SmokeMember[] = [
    { id: 1, name: 'Sarah Chen', role: 'Engineering Lead', avatar: 'SC' },
    { id: 2, name: 'Alex Rivera', role: 'Senior Developer', avatar: 'AR' },
    { id: 3, name: 'Jordan Kim', role: 'UX Designer', avatar: 'JK' },
  ];

  readonly memberLoader = async (
    request: AppOptionsLoadRequest,
  ): Promise<AppRemoteOptionsResult<SmokeMember>> => {
    const q = request.query.toLowerCase();
    const filtered = q
      ? this.teamMembers.filter(
          (m) => m.name.toLowerCase().includes(q) || m.role.toLowerCase().includes(q),
        )
      : [...this.teamMembers];
    const start = (request.page - 1) * request.pageSize;
    const items = filtered.slice(start, start + request.pageSize);
    return { items, total: filtered.length, hasMore: start + items.length < filtered.length };
  };

  readonly smokeTableColumns = [
    { field: 'name', header: 'Name', sortable: true, filter: 'text' as const },
    { field: 'status', header: 'Status', filter: 'select' as const },
  ];
}
