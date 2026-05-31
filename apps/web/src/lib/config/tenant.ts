/**
 * Resuelve el tenantId del request actual.
 *
 * Single-tenant (hoy): default 'TI724', override por env var `TENANT_ID`.
 *
 * Multi-tenant Fase 1: este helper se refactoriza para resolver por request
 * (session, header, subdomain). El contrato se persiste por tenant; el resto
 * del producto debe usar resolveTenantId() en lugar de hardcodear strings.
 */

export const DEFAULT_TENANT_ID = 'TI724';

export function resolveTenantId(): string {
  return process.env.TENANT_ID ?? DEFAULT_TENANT_ID;
}
