export function resolveMaintenanceWorkOrderError(err: unknown, fallbackKey: string): string {
  const body = err as { error?: { code?: string; message?: string }; message?: string };
  const code = body?.error?.code ?? '';
  if (code) {
    return `maintenanceWorkOrderErrors.${code}`;
  }
  return fallbackKey;
}
