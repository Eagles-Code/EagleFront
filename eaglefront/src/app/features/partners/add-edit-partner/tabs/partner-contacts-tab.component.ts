import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { revealFormValidationErrors } from '../../../../core/forms/reveal-form-validation.util';
import { arabicNameValidators, englishNameValidators } from '../../../../core/forms/locale-text.validators';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { PartnerContactDetailDto } from '../../../../core/models/partner.model';
import { PartnerContactsService } from '../../../../core/partners/partner-contacts.service';
import { bilingualLabel, resolvePartnerFormError } from '../../partner.util';
import { bindPartnerTabLoad } from './partner-tab-load.util';

@Component({
  selector: 'app-partner-contacts-tab',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './partner-contacts-tab.component.html',
  styleUrls: [
    '../../../products/add-edit-product/product-form.shared.scss',
    './partner-sub-entity.shared.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnerContactsTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contactsApi = inject(PartnerContactsService);
  protected readonly i18n = inject(I18nService);

  readonly partnerPublicId = input.required<string>();
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly rows = signal<PartnerContactDetailDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly adding = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly lang = this.i18n.lang;

  protected readonly addForm = this.fb.nonNullable.group({
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    isPrimary: [false],
  });

  constructor() {
    bindPartnerTabLoad(() => this.partnerPublicId(), () => this.load());
  }

  load(): void {
    this.loading.set(true);
    this.contactsApi
      .list(this.partnerPublicId())
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.rows.set(items),
        error: (err) => {
          this.rows.set([]);
          this.saveFailed.emit(resolvePartnerFormError(err, this.i18n));
        },
      });
  }

  contactName(row: PartnerContactDetailDto): string {
    return bilingualLabel(row.nameAr, row.nameEn, this.lang());
  }

  trySave(): void {
    this.addContact();
  }

  addContact(): void {
    if (!this.canSave()) {
      return;
    }
    if (this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      this.saveFailed.emit('');
      return;
    }
    this.showFieldErrors.set(false);
    const raw = this.addForm.getRawValue();
    this.adding.set(true);
    this.contactsApi
      .create(this.partnerPublicId(), {
        nameAr: raw.nameAr.trim(),
        nameEn: raw.nameEn.trim(),
        isPrimary: raw.isPrimary,
      })
      .pipe(finalize(() => this.adding.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.addForm.reset({ nameAr: '', nameEn: '', isPrimary: false });
          this.saved.emit();
          this.load();
        },
        error: (err) => this.saveFailed.emit(resolvePartnerFormError(err, this.i18n)),
      });
  }

  deleteRow(row: PartnerContactDetailDto): void {
    if (!this.canSave()) {
      return;
    }
    const msg = this.i18n.translate('partnerForm.confirmDeleteRow');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.contactsApi
      .delete(this.partnerPublicId(), row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.saveFailed.emit(resolvePartnerFormError(err, this.i18n)),
      });
  }
}
