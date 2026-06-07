import {
  LegalRecordCategory,
  LegalRecordStatus,
  LeavingReasonType,
  PenaltyType,
  ViolationType,
  WarningLevel,
} from '../../../core/models/legal-record.model';

export function legalRecordStatusLabelKey(status: LegalRecordStatus): string {
  switch (status) {
    case LegalRecordStatus.Draft:
      return 'legal.status.draft';
    case LegalRecordStatus.UnderInvestigation:
      return 'legal.status.underInvestigation';
    case LegalRecordStatus.PendingApproval:
      return 'legal.status.pendingApproval';
    case LegalRecordStatus.Approved:
      return 'legal.status.approved';
    case LegalRecordStatus.Closed:
      return 'legal.status.closed';
    default:
      return 'legal.status.draft';
  }
}

export function legalRecordStatusBadgeClass(status: LegalRecordStatus): string {
  switch (status) {
    case LegalRecordStatus.UnderInvestigation:
      return 'hr-status-chip hr-status-chip--rejected';
    case LegalRecordStatus.PendingApproval:
      return 'hr-status-chip hr-status-chip--pending';
    case LegalRecordStatus.Approved:
      return 'hr-status-chip hr-status-chip--approved';
    case LegalRecordStatus.Closed:
      return 'hr-status-chip hr-status-chip--draft';
    default:
      return 'hr-status-chip hr-status-chip--draft';
  }
}

export function legalRecordCategoryLabelKey(category: LegalRecordCategory): string {
  switch (category) {
    case LegalRecordCategory.Violation:
      return 'legal.category.violation';
    case LegalRecordCategory.Warning:
      return 'legal.category.warning';
    case LegalRecordCategory.Penalty:
      return 'legal.category.penalty';
    case LegalRecordCategory.EndOfService:
      return 'legal.category.endOfService';
    default:
      return 'legal.category.violation';
  }
}

export function violationTypeLabelKey(type: ViolationType): string {
  switch (type) {
    case ViolationType.FrequentLateness:
      return 'legal.violationType.frequentLateness';
    case ViolationType.PerformanceNegligence:
      return 'legal.violationType.performanceNegligence';
    case ViolationType.AbsenceWithoutExcuse:
      return 'legal.violationType.absenceWithoutExcuse';
    case ViolationType.Misconduct:
      return 'legal.violationType.misconduct';
    case ViolationType.PolicyViolation:
      return 'legal.violationType.policyViolation';
    default:
      return 'legal.violationType.other';
  }
}

export function warningLevelLabelKey(level: WarningLevel): string {
  switch (level) {
    case WarningLevel.First:
      return 'legal.warningLevel.first';
    case WarningLevel.Second:
      return 'legal.warningLevel.second';
    case WarningLevel.Final:
      return 'legal.warningLevel.final';
    default:
      return 'legal.warningLevel.first';
  }
}

export function penaltyTypeLabelKey(type: PenaltyType): string {
  switch (type) {
    case PenaltyType.Deduction:
      return 'legal.penaltyType.deduction';
    case PenaltyType.Suspension:
      return 'legal.penaltyType.suspension';
    case PenaltyType.Termination:
      return 'legal.penaltyType.termination';
    default:
      return 'legal.penaltyType.warning';
  }
}

export function leavingReasonLabelKey(reason: LeavingReasonType): string {
  switch (reason) {
    case LeavingReasonType.Resignation:
      return 'legal.leavingReason.resignation';
    case LeavingReasonType.Termination:
      return 'legal.leavingReason.termination';
    case LeavingReasonType.ContractEnd:
      return 'legal.leavingReason.contractEnd';
    case LeavingReasonType.Retirement:
      return 'legal.leavingReason.retirement';
    default:
      return 'legal.leavingReason.other';
  }
}

export function resolveLegalRecordError(err: unknown, lang: 'ar' | 'en'): string {
  const fallback = lang === 'en' ? 'Unable to complete the legal record operation.' : 'تعذر إكمال عملية السجل القانوني.';
  if (!err || typeof err !== 'object') return fallback;
  const e = err as { error?: { message?: string; Message?: string } };
  return e.error?.message ?? e.error?.Message ?? fallback;
}

export function formatLegalDate(value: string | undefined): string {
  if (!value) return '—';
  const d = value.slice(0, 10);
  const [y, m, day] = d.split('-');
  if (!y || !m || !day) return value;
  return `${day}/${m}/${y}`;
}
