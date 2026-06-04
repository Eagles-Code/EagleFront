/** Attach serial fields to transfer line API bodies (opening-balance style). */
export function appendSerialFieldsToLineBody(
  body: Record<string, unknown>,
  serialNo: string | null | undefined,
): void {
  const serial = serialNo?.trim();
  if (!serial) {
    return;
  }
  body['serialNo'] = serial;
  body['SerialNo'] = serial;
  body['serialNumbers'] = [serial];
  body['SerialNumbers'] = [serial];
}

function strFromObject(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v).trim() || null;
}

/** Read serial from API line DTO (string, array, or nested objects). */
export function readTransferLineSerialNo(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const o = raw as Record<string, unknown>;
  const direct =
    strFromObject(o, 'serialNo', 'SerialNo') ??
    strFromObject(o, 'serialNumber', 'SerialNumber') ??
    strFromObject(o, 'serial', 'Serial');
  if (direct) {
    return direct;
  }

  const arr = o['serialNumbers'] ?? o['SerialNumbers'];
  if (!Array.isArray(arr) || arr.length === 0) {
    return null;
  }

  const first = arr[0];
  if (typeof first === 'string') {
    return first.trim() || null;
  }
  if (first && typeof first === 'object') {
    return readTransferLineSerialNo(first);
  }
  return null;
}
