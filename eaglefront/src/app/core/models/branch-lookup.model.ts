/** `BranchLookupDto` from docs/02-CORE-SETUP — GET `/api/branches/lookup`. */
export interface BranchLookupItem {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  organizationPublicId: string;
}
