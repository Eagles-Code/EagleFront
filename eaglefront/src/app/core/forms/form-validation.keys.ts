/** Reusable i18n error-key maps for app-form-field-footer. */
export const FORM_VALIDATION = {
  nameAr: {
    required: 'brandForm.validation.nameArRequired',
    arabicOnly: 'forms.validation.arabicOnly',
    maxlength: 'forms.validation.maxLength',
  },
  nameEn: {
    required: 'brandForm.validation.nameEnRequired',
    englishOnly: 'forms.validation.englishOnly',
    maxlength: 'forms.validation.maxLength',
  },
  requiredOnly: {
    required: 'forms.validation.required',
  },
  branch: {
    required: 'safeForm.validation.branchRequired',
  },
  date: {
    required: 'fiscalYearForm.validation.startDateRequired',
  },
  minZero: {
    min: 'forms.validation.minZero',
  },
  maxValue: {
    max: 'forms.validation.max',
  },
  email: {
    email: 'userForm.validation.emailInvalid',
  },
  maxLength: {
    maxlength: 'forms.validation.maxLength',
  },
} as const;

export const LOCALE_NAME_MAX = 250;
