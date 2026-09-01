import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { I18nService } from '../../../core/i18n/i18n.service';

interface ModuleData {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  icon: string;
  basePath: string;
  mode?: 'list' | 'create' | 'edit' | 'details';
}

@Component({
  selector: 'app-hr-module-page',
  imports: [RouterLink, FormsModule, AppDateInputComponent],
  templateUrl: './hr-module-page.component.html',
  styleUrls: ['./hr-module-page.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrModulePageComponent {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly data = this.route.snapshot.data as ModuleData;
  protected readonly mode = this.data.mode ?? 'list';
  protected readonly publicId = this.route.snapshot.paramMap.get('publicId');
  protected readonly search = signal('');
  protected readonly status = signal('active');
  protected readonly titleValue = signal('');
  protected readonly employeeValue = signal('');
  protected readonly dateValue = signal('');
  protected readonly endDateValue = signal('');
  protected readonly amountValue = signal('');
  protected readonly notesValue = signal('');
  protected readonly savedMessage = signal<string | null>(null);

  protected readonly sampleCode = computed(() => {
    const key = this.moduleKey().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'HR';
    return `${key}-001`;
  });

  protected title(): string {
    return this.i18n.lang() === 'en' ? this.data.titleEn : this.data.titleAr;
  }

  protected description(): string {
    return this.i18n.lang() === 'en' ? this.data.descriptionEn : this.data.descriptionAr;
  }

  protected modeTitle(): string {
    if (this.mode === 'create') {
      return this.i18n.lang() === 'en' ? `New ${this.title()}` : `إضافة ${this.title()}`;
    }
    if (this.mode === 'edit') {
      return this.i18n.lang() === 'en' ? `Edit ${this.title()}` : `تعديل ${this.title()}`;
    }
    if (this.mode === 'details') {
      return this.i18n.lang() === 'en' ? `${this.title()} details` : `تفاصيل ${this.title()}`;
    }
    return this.title();
  }

  protected moduleKey(): string {
    return this.data.basePath.split('/').filter(Boolean).pop() ?? 'hr';
  }

  protected sampleTitle(): string {
    const ar: Record<string, string> = {
      approvals: 'طلب ينتظر الموافقة',
      'public-holidays': 'إجازة رسمية',
      'leave-balances': 'رصيد إجازة سنوية',
      performance: 'تقييم أداء ربع سنوي',
      training: 'دورة تدريبية',
      disciplinary: 'إجراء تأديبي',
      'org-chart': 'علاقة مدير مباشر',
    };
    const en: Record<string, string> = {
      approvals: 'Request pending approval',
      'public-holidays': 'Public holiday',
      'leave-balances': 'Annual leave balance',
      performance: 'Quarterly performance review',
      training: 'Training course',
      disciplinary: 'Disciplinary action',
      'org-chart': 'Direct manager relation',
    };
    return this.i18n.lang() === 'en' ? en[this.moduleKey()] ?? this.title() : ar[this.moduleKey()] ?? this.title();
  }

  protected primaryFieldLabel(): string {
    const ar: Record<string, string> = {
      approvals: 'عنوان الموافقة',
      'public-holidays': 'اسم الإجازة',
      'leave-balances': 'نوع الإجازة',
      performance: 'عنوان التقييم',
      training: 'اسم البرنامج التدريبي',
      disciplinary: 'نوع الإجراء',
      'org-chart': 'المسمى / العلاقة',
    };
    const en: Record<string, string> = {
      approvals: 'Approval title',
      'public-holidays': 'Holiday name',
      'leave-balances': 'Leave type',
      performance: 'Review title',
      training: 'Training program',
      disciplinary: 'Action type',
      'org-chart': 'Title / relation',
    };
    return this.i18n.lang() === 'en' ? en[this.moduleKey()] ?? 'Name / title' : ar[this.moduleKey()] ?? 'الاسم / العنوان';
  }

  protected employeeFieldLabel(): string {
    const ar: Record<string, string> = {
      'public-holidays': 'النطاق',
      'org-chart': 'الموظف',
    };
    const en: Record<string, string> = {
      'public-holidays': 'Scope',
      'org-chart': 'Employee',
    };
    return this.i18n.lang() === 'en' ? en[this.moduleKey()] ?? 'Employee' : ar[this.moduleKey()] ?? 'الموظف';
  }

  protected amountFieldLabel(): string {
    const ar: Record<string, string> = {
      'leave-balances': 'الرصيد بالأيام',
      performance: 'الدرجة',
      training: 'التكلفة',
      disciplinary: 'قيمة الجزاء',
    };
    const en: Record<string, string> = {
      'leave-balances': 'Balance days',
      performance: 'Score',
      training: 'Cost',
      disciplinary: 'Penalty value',
    };
    return this.i18n.lang() === 'en' ? en[this.moduleKey()] ?? 'Value' : ar[this.moduleKey()] ?? 'القيمة';
  }

  protected showAmountField(): boolean {
    return ['leave-balances', 'performance', 'training', 'disciplinary'].includes(this.moduleKey());
  }

  protected applyFilters(): void {
    this.savedMessage.set(this.i18n.lang() === 'en' ? 'Filters applied.' : 'تم تطبيق الفلاتر.');
  }

  protected save(): void {
    if (!this.titleValue().trim()) {
      this.savedMessage.set(this.i18n.lang() === 'en' ? 'Please enter the main title first.' : 'أدخل العنوان الأساسي أولاً.');
      return;
    }
    const id = this.publicId || 'draft-preview';
    this.savedMessage.set(this.i18n.lang() === 'en' ? 'Saved locally until the API is connected.' : 'تم حفظ البيانات محلياً لحين توصيل الـ API.');
    void this.router.navigateByUrl(`${this.data.basePath}/${id}`);
  }

  protected features(): string[] {
    const en = [
      'Management table with filters and actions',
      'Create and edit form layout',
      'Details view with timeline and summary cards',
      'Ready to connect once the matching API endpoints are exposed',
    ];
    const ar = [
      'جدول إدارة مع فلاتر وإجراءات',
      'تصميم نموذج إضافة وتعديل',
      'صفحة تفاصيل مع timeline وكروت ملخص',
      'جاهزة للتوصيل عند إتاحة endpoints الخاصة بها',
    ];
    return this.i18n.lang() === 'en' ? en : ar;
  }
}
