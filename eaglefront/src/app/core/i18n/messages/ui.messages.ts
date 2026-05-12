/** Nested message trees for AR / EN (flat dot-keys resolved at runtime). */
export const AR_MESSAGES = {
  login: {
    hero: {
      title: 'أمان، كفاءة، وموثوقية',
      subtitle:
        'نظام متكامل لإدارة الموارد المؤسسية يجمع بين دقة البيانات وسهولة الاستخدام لدعم اتخاذ القرارات الإستراتيجية.',
    },
    brand: { title: 'نظام الموارد المؤسسية' },
    tagline: 'مرحباً بك مجدداً، يرجى تسجيل الدخول للوصول إلى حسابك',
    fields: {
      user: 'اسم المستخدم أو البريد الإلكتروني',
      password: 'كلمة المرور',
      branch: 'اختر الفرع',
    },
    placeholders: { user: 'example@company.com', password: '••••••••' },
    branch: { none: '— بدون تحديد (اختياري) —' },
    remember: 'تذكرني',
    forgot: 'نسيت كلمة المرور؟',
    submit: 'تسجيل الدخول',
    submitting: 'جاري تسجيل الدخول…',
    errors: { network: 'تعذّر الاتصال بالخادم. حاول مرة أخرى.', generic: 'حدث خطأ غير متوقع.' },
    a11y: {
      toggleShow: 'إظهار كلمة المرور',
      toggleHide: 'إخفاء كلمة المرور',
      helpFab: 'مساعدة ودعم',
      langGroup: 'اختيار اللغة',
    },
    lang: { ar: 'العربية', en: 'English' },
    footer: { company: 'بواسطة شركة النخبة للبرمجيات', versionPrefix: 'إصدار' },
  },
  shell: {
    brand: 'Eagle',
    signOut: 'تسجيل الخروج',
    lang: { ar: 'عربي', en: 'EN' },
    nav: {
      aria: 'التنقل الرئيسي',
      sections: {
        core: 'عام',
        inventory: 'المخزون',
        finance: 'المالية',
      },
      items: {
        dashboard: 'لوحة التحكم',
        inventoryItems: 'الأصناف والمخزون',
        inventoryWarehouses: 'المستودعات',
        financeInvoices: 'الفواتير',
        financeReports: 'التقارير المالية',
      },
    },
    profile: {
      title: 'حسابي',
      viewProfile: 'الملف الشخصي',
      branch: 'الفرع',
      roles: 'الأدوار',
      permissions: 'الصلاحيات',
      loading: 'جاري تحميل بيانات المستخدم…',
    },
    placeholder: {
      hint: 'هذه الصفحة مخصصة للربط لاحقاً مع واجهة الـ API.',
      fallback: 'صفحة',
    },
  },
  dashboard: {
    title: 'لوحة التحكم',
    intro: 'منطقة بعد تسجيل الدخول. اربط الوحدات من مجلد docs/ هنا أثناء تكامل واجهات الـ API.',
    meta: 'رقم الفرع: {{branchId}} · عدد الصلاحيات: {{permCount}}',
  },
  theme: {
    light: 'مظهر فاتح',
    dark: 'مظهر داكن',
    ariaGroup: 'اختيار المظهر (فاتح أو داكن)',
  },
} as const;

export const EN_MESSAGES = {
  login: {
    hero: {
      title: 'Security, efficiency, and reliability',
      subtitle:
        'An integrated ERP that combines data accuracy with ease of use to support strategic decision-making.',
    },
    brand: { title: 'Enterprise Resource Planning' },
    tagline: 'Welcome back. Please sign in to access your account.',
    fields: {
      user: 'Username or email',
      password: 'Password',
      branch: 'Branch',
    },
    placeholders: { user: 'example@company.com', password: '••••••••' },
    branch: { none: '— Optional: no branch —' },
    remember: 'Remember me',
    forgot: 'Forgot password?',
    submit: 'Sign in',
    submitting: 'Signing in…',
    errors: { network: 'Could not reach the server. Try again.', generic: 'Something went wrong.' },
    a11y: {
      toggleShow: 'Show password',
      toggleHide: 'Hide password',
      helpFab: 'Help and support',
      langGroup: 'Language selection',
    },
    lang: { ar: 'العربية', en: 'English' },
    footer: { company: 'By Elites Software Company', versionPrefix: 'Ver' },
  },
  shell: {
    brand: 'Eagle',
    signOut: 'Sign out',
    lang: { ar: 'AR', en: 'EN' },
    nav: {
      aria: 'Main navigation',
      sections: {
        core: 'Overview',
        inventory: 'Inventory',
        finance: 'Finance',
      },
      items: {
        dashboard: 'Dashboard',
        inventoryItems: 'Items & stock',
        inventoryWarehouses: 'Warehouses',
        financeInvoices: 'Invoices',
        financeReports: 'Financial reports',
      },
    },
    profile: {
      title: 'My account',
      viewProfile: 'Profile',
      branch: 'Branch',
      roles: 'Roles',
      permissions: 'Permissions',
      loading: 'Loading user…',
    },
    placeholder: {
      hint: 'This page is a stub until the API is wired.',
      fallback: 'Page',
    },
  },
  dashboard: {
    title: 'Dashboard',
    intro: 'Authenticated area. Connect modules from docs/ here as you integrate APIs.',
    meta: 'Branch ID: {{branchId}} · Permissions: {{permCount}}',
  },
  theme: {
    light: 'Light theme',
    dark: 'Dark theme',
    ariaGroup: 'Choose light or dark theme',
  },
} as const;
