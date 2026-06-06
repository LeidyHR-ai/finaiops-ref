import type { Session } from 'next-auth';

/**
 * Tenant resolution lives in the user session (Postgres `users.tenant_id`),
 * NOT in process.env. Issue 1/7 (C1) of the 2026-06-05 adversarial review.
 *
 * Use `getSessionTenantId(session)` from any server component / API route
 * that has already called `await auth()`. The function throws when the
 * session is missing or malformed so that a tenant-blind code path is
 * impossible to reach by accident.
 */

export const DEFAULT_TENANT_ID = 'TI724';

const TENANT_ID_SHAPE = /^[A-Z0-9_-]{1,32}$/;

export function isValidTenantId(value: unknown): value is string {
  return typeof value === 'string' && TENANT_ID_SHAPE.test(value);
}

export class MissingTenantError extends Error {
  constructor(reason: string) {
    super(`tenantId not resolvable from session: ${reason}`);
    this.name = 'MissingTenantError';
  }
}

export function getSessionTenantId(session: Session | null | undefined): string {
  if (!session?.user) {
    throw new MissingTenantError('no session');
  }
  const tenantId = session.user.tenantId;
  if (!isValidTenantId(tenantId)) {
    throw new MissingTenantError(`invalid shape: ${String(tenantId)}`);
  }
  return tenantId;
}
