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
    dateNotBefore: 'forms.validation.dateNotBefore',
    dateRange: 'forms.validation.dateRange',
  },
  minZero: {
    min: 'forms.validation.minZero',
  },
  minAmount: {
    min: 'forms.validation.minAmount',
  },
  maxValue: {
    max: 'forms.validation.max',
  },
  email: {
    required: 'forms.validation.required',
    email: 'userForm.validation.emailInvalid',
  },
  username: {
    required: 'forms.validation.required',
    usernameStartLetter: 'forms.validation.usernameStartLetter',
    maxlength: 'forms.validation.maxLength',
  },
  phone: {
    phoneInvalid: 'forms.validation.phoneInvalid',
    maxlength: 'forms.validation.maxLength',
  },
  entityName: {
    required: 'forms.validation.required',
    entityNameStartLetter: 'forms.validation.entityNameStartLetter',
    maxlength: 'forms.validation.maxLength',
  },
  maxLength: {
    maxlength: 'forms.validation.maxLength',
  },
} as const;

export const LOCALE_NAME_MAX = 250;
