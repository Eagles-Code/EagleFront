import { CrmActivityType } from './crm-activity.model';
import { CrmActivityPriority, LeadSourceType, LeadStatus } from './crm-lead.model';
import { OpportunityStatus } from './crm-opportunity.model';

export const CRM_LEAD_STATUS_MAP: Record<string, number> = {
  New: LeadStatus.New,
  Contacted: LeadStatus.Contacted,
  Qualified: LeadStatus.Qualified,
  Converted: LeadStatus.Converted,
  Lost: LeadStatus.Lost,
};

export const CRM_LEAD_SOURCE_MAP: Record<string, number> = {
  Website: LeadSourceType.Website,
  Referral: LeadSourceType.Referral,
  ColdCall: LeadSourceType.ColdCall,
  SocialMedia: LeadSourceType.SocialMedia,
  Exhibition: LeadSourceType.Exhibition,
  EmailCampaign: LeadSourceType.EmailCampaign,
  Advertisement: LeadSourceType.Advertisement,
  Other: LeadSourceType.Other,
};

export const CRM_ACTIVITY_TYPE_MAP: Record<string, number> = {
  Call: CrmActivityType.Call,
  Meeting: CrmActivityType.Meeting,
  Email: CrmActivityType.Email,
  Visit: CrmActivityType.Visit,
  Task: CrmActivityType.Task,
  Reminder: CrmActivityType.Reminder,
};

export const CRM_ACTIVITY_PRIORITY_MAP: Record<string, number> = {
  Low: CrmActivityPriority.Low,
  Medium: CrmActivityPriority.Medium,
  High: CrmActivityPriority.High,
};

export const CRM_OPPORTUNITY_STATUS_MAP: Record<string, number> = {
  Open: OpportunityStatus.Open,
  Won: OpportunityStatus.Won,
  Lost: OpportunityStatus.Lost,
};
