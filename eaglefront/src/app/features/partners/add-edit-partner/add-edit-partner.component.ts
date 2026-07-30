import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { combineLatest } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { PartnerDetailDto } from '../../../core/models/partner.model';
import { PARTNERS_PARTNER_PERMISSIONS } from '../../../core/partners/partners-permissions';
import { PartnersService } from '../../../core/partners/partners.service';
import { partnerDisplayName } from '../partner.util';
import { PartnerSummaryPanelComponent } from './partner-summary-panel.component';
import { PartnerAddressesTabComponent } from './tabs/partner-addresses-tab.component';
import { PartnerBasicTabComponent } from './tabs/partner-basic-tab.component';
import { PartnerContactsTabComponent } from './tabs/partner-contacts-tab.component';
import { PartnerPriceListsTabComponent } from './tabs/partner-price-lists-tab.component';

export type PartnerFormTabId = 'basic' | 'addresses' | 'price-lists' | 'contacts';

const TAB_IDS: PartnerFormTabId[] = ['basic', 'addresses', 'price-lists', 'contacts'];

const PARTNER_FORM_TABS: ReadonlyArray<{
  id: PartnerFormTabId;
  labelKey: string;
  icon: string;
}> = [
  { id: 'basic', labelKey: 'partnerForm.tabBasic', icon: 'info' },
  { id: 'addresses', labelKey: 'partnerForm.tabAddresses', icon: 'location_on' },
  { id: 'price-lists', labelKey: 'partnerForm.tabPriceLists', icon: 'sell' },
  { id: 'contacts', labelKey: 'partnerForm.tabContacts', icon: 'contacts' },
];

@Component({
  selector: 'app-add-edit-partner',
  imports: [
    TranslatePipe,
    PartnerSummaryPanelComponent,
    PartnerBasicTabComponent,
    PartnerAddressesTabComponent,
    PartnerPriceListsTabComponent,
    PartnerContactsTabComponent,
  ],
  templateUrl: './add-edit-partner.component.html',
  styleUrls: ['../../products/add-edit-product/product-form.shared.scss', './add-edit-partner.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditPartnerComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  @ViewChild(PartnerBasicTabComponent) private basicTab?: PartnerBasicTabComponent;
  @ViewChild(PartnerAddressesTabComponent) private addressesTab?: PartnerAddressesTabComponent;
  @ViewChild(PartnerPriceListsTabComponent) private priceListsTab?: PartnerPriceListsTabComponent;
  @ViewChild(PartnerContactsTabComponent) private contactsTab?: PartnerContactsTabComponent;

  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly partnersApi = inject(PartnersService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly detail = signal<PartnerDetailDto | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly activeTab = signal<PartnerFormTabId>('basic');

  protected readonly tabs = PARTNER_FORM_TABS;
  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly tabsEnabled = computed(() => !this.isCreate() && !!this.publicId());

  protected readonly saveButtonKey = computed(() =>
    this.isCreate() && this.activeTab() === 'basic' ? 'partnerForm.saveAndContinue' : 'partnerForm.save',
  );

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'partnerForm.pageTitleCreate' : 'partnerForm.pageTitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'partnerForm.breadcrumbCreate' : 'partnerForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('partnerForm.noPermission'), 'add-edit-partner-perm-0');
      }
      if (!this.tabsEnabled()) {
        toastPermissionWarning(this.toast, this.i18n.translate('partnerForm.tabsDisabledHint'), 'add-edit-partner-perm-1');
      }
    });

    const tab = this.route.snapshot.queryParamMap.get('tab') as PartnerFormTabId | null;
    if (tab && TAB_IDS.includes(tab)) {
      this.activeTab.set(tab);
    }
    this.ensureValidActiveTab();

    combineLatest([this.route.paramMap, this.route.url])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, url]) => {
        const pid = params.get('publicId');
        const isNew = url.some((s) => s.path === 'new');
        this.syncRouteState(pid, isNew);
      });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const tab = params.get('tab') as PartnerFormTabId | null;
      if (tab && TAB_IDS.includes(tab) && !this.tabDisabled(tab)) {
        this.activeTab.set(tab);
      } else {
        this.ensureValidActiveTab();
      }
    });

    afterNextRender(() => {
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.initLoad(),
        error: () => this.initLoad(),
      });
    });
  }

  protected summaryDisplayName(): string {
    const d = this.detail();
    if (!d) {
      return this.i18n.translate('partnerForm.summaryNamePlaceholder');
    }
    return partnerDisplayName(d, this.lang());
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? this.can(PARTNERS_PARTNER_PERMISSIONS.create)
      : this.can(PARTNERS_PARTNER_PERMISSIONS.edit);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? this.can(PARTNERS_PARTNER_PERMISSIONS.create)
      : this.can(PARTNERS_PARTNER_PERMISSIONS.view);
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
  }

  protected tabDisabled(tab: PartnerFormTabId): boolean {
    return tab !== 'basic' && !this.tabsEnabled();
  }

  protected setTab(tab: PartnerFormTabId): void {
    if (this.tabDisabled(tab)) {
      return;
    }
    this.activeTab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/partners');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }
    const tab = this.activeTab();
    const done = () => this.saving.set(false);

    if (tab === 'basic') {
      this.saving.set(true);
      this.basicTab?.trySave();
      return;
    }

    this.saving.set(true);
    switch (tab) {
      case 'addresses':
        this.addressesTab?.trySave();
        break;
      case 'price-lists':
        this.priceListsTab?.trySave();
        break;
      case 'contacts':
        this.contactsTab?.trySave();
        break;
      default:
        done();
    }
  }

  protected onBasicCreated(id: string): void {
    this.saving.set(false);
    this.isCreate.set(false);
    this.publicId.set(id);
    this.success.set(this.i18n.translate('partnerForm.saveBasicTabsEnabled'));
    const nextTab: PartnerFormTabId = 'addresses';
    this.activeTab.set(nextTab);
    void this.router.navigate(['/app/partners', id, 'edit'], {
      queryParams: { tab: nextTab },
      replaceUrl: true,
    });
    this.reloadDetail(id);
  }

  protected onBasicSaved(): void {
    this.saving.set(false);
    this.success.set(this.i18n.translate('partnerForm.saveSuccess'));
    const pid = this.publicId();
    if (pid) {
      this.reloadDetail(pid);
    }
  }

  protected onTabSaved(): void {
    this.saving.set(false);
    this.success.set(this.i18n.translate('partnerForm.saveSuccess'));
  }

  protected onSaveFailed(msg: string): void {
    this.saving.set(false);
    if (msg) {
      this.error.set(msg);
    }
  }

  protected onDetailLoaded(d: PartnerDetailDto): void {
    this.detail.set(d);
  }

  private initLoad(): void {
    if (!this.canAccessPage()) {
      return;
    }
    const pid = this.publicId();
    if (pid) {
      this.reloadDetail(pid);
    }
  }

  private syncRouteState(publicIdParam: string | null, isNewRoute: boolean): void {
    const prevPid = this.publicId();
    const isCreate = isNewRoute || !publicIdParam;
    this.isCreate.set(isCreate);
    const editId = !isCreate && publicIdParam ? publicIdParam : null;
    this.publicId.set(editId);
    this.ensureValidActiveTab();

    if (!this.canAccessPage()) {
      return;
    }
    if (editId && editId !== prevPid) {
      this.reloadDetail(editId);
    }
  }

  private ensureValidActiveTab(): void {
    if (!this.tabsEnabled() && this.activeTab() !== 'basic') {
      this.activeTab.set('basic');
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { tab: 'basic' },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  private reloadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.partnersApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.detail.set(d);
          this.basicTab?.patchFromDetail(d);
        },
        error: (err) =>
          this.onSaveFailed(
            err instanceof Error ? err.message : this.i18n.translate('login.errors.generic'),
          ),
      });
  }
}
