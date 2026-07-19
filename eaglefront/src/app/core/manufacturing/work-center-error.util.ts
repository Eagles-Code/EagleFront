import type { ApiBusinessError } from '../errors/api-business.error';

const WORK_CENTER_ERROR_KEYS: Record<string, string> = {
  'Manufacturing.WorkCenterNotFound': 'manufacturingWorkCenterErrors.notFound',
  'Manufacturing.WorkCenterDuplicateCode': 'manufacturingWorkCenterErrors.duplicateCode',
  'Manufacturing.WorkCenterInactive': 'manufacturingWorkCenterErrors.inactive',
  'Manufacturing.WorkCenterUnderMaintenance': 'manufacturingWorkCenterErrors.underMaintenance',
  'Manufacturing.WorkCenterImportInvalidFile': 'manufacturingWorkCenterErrors.importInvalidFile',
  'Manufacturing.WorkCenterImportEmptyFile': 'manufacturingWorkCenterErrors.importEmptyFile',
  FixedAssetNotFound: 'manufacturingWorkCenterErrors.assetNotFound',
  'FixedAsset.NotFound': 'manufacturingWorkCenterErrors.assetNotFound',
};

export function resolveWorkCenterErrorKey(err: unknown): string | null {
  if (!err || typeof err !== 'object') {
    return null;
  }
  const business = err as ApiBusinessError;
  const code = business.code ?? business.errors?.[0] ?? null;
  if (!code || typeof code !== 'string') {
    return null;
  }
  return WORK_CENTER_ERROR_KEYS[code] ?? null;
}
