/** `BranchLookupDto` — branch lookup route in docs/02 Core (e.g. GET `/api/branches/lookup`). */
export interface BranchLookupItem {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  organizationPublicId: string;
}
