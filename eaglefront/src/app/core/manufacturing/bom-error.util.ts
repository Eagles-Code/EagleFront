import { collectApiErrorCodes } from '../api/translate-api-error-code.util';

const BOM_ERROR_KEYS: Record<string, string> = {
  'Manufacturing.BomNotFound': 'manufacturingBomErrors.notFound',
  'Manufacturing.BomNotApproved': 'manufacturingBomErrors.notApproved',
  'Manufacturing.BomNotEditable': 'manufacturingBomErrors.notEditable',
  'Manufacturing.BomInUse': 'manufacturingBomErrors.inUse',
  'Manufacturing.BomCircularReference': 'manufacturingBomErrors.circularReference',
  'Manufacturing.BomInvalidEffectiveDates': 'manufacturingBomErrors.invalidEffectiveDates',
  'Manufacturing.BomRawMaterialAsOutput': 'manufacturingBomErrors.rawMaterialAsOutput',
  'Manufacturing.BomFinishedGoodRequired': 'manufacturingBomErrors.finishedGoodRequired',
  'Manufacturing.BomKitCannotCreateProductionOrder': 'manufacturingBomErrors.kitCannotCreateProductionOrder',
};

export function resolveBomErrorKey(err: unknown): string | null {
  for (const code of collectApiErrorCodes(err)) {
    const key = BOM_ERROR_KEYS[code];
    if (key) {
      return key;
    }
  }
  return null;
}
