# متطلبات الباك إند — السنوات المالية

**الحالة:** مُنفَّذ في الباك ومربوط في الفرونت (ما عدا `GET /api/accounting/reports/trial-balance` العام إن لزم تقارير منفصلة).

## Endpoints المستخدمة في الفرونت

| # | Endpoint | الاستخدام |
|---|----------|-----------|
| 1 | `GET/POST/PUT/DELETE /api/accounting/fiscal-years` | قائمة، إنشاء، تعديل، حذف |
| 2 | `GET /api/accounting/fiscal-years/current` | السنة النشطة في صفحة الإدارة |
| 3 | `GET .../periods` | شبكة الفترات + جدول التفاصيل (`closedAt`, `journalEntryCount`) |
| 4 | `GET .../financial-summary?branchPublicId` | بطاقة الميزان في التفاصيل |
| 5 | `GET .../operation-stats?branchPublicId` | إحصائيات العمليات في التفاصيل |
| 6 | `GET .../trial-balance/print?branchPublicId` | طباعة ميزان المراجعة |
| 7 | `GET .../period-change-log` | سجل تغييرات الفترات |
| 8 | `POST .../close` و `.../reopen` | إغلاق/إعادة فتح سنة وفترة |

## فرع الجلسة

`branchPublicId` يُحفظ عند تسجيل الدخول (`LoginResponseData` / اختيار الفرع في نموذج الدخول) ويُمرَّر لـ endpoints التي تتطلب فرعاً.

## ملاحظات

- إنشاء سنة: `endDate` = `startDate + 12 شهر − 1 يوم` (تحقق في الفرونت والباك).
- أخطاء: `AccountingFiscalYear.MustSpanTwelveMonths`, `AccountingFiscalYear.NoActiveFiscalYear`.
