/**
 * Hardcoded sub_account_id → human name. The fact tables only have
 * sub_account_id; sub_account_name lives in silver_focus_cost. Rather
 * than join the heavy silver table for every read, we cache the mapping
 * at module level (3 subscriptions in Fase 0).
 *
 * If a new sub is onboarded, add it here and rebuild. In Fase 1 multi-tenant,
 * this becomes a `tenants` table in Postgres.
 */
const MAP: Record<string, string> = {
  '/subscriptions/99583ee4-7198-4398-a886-2733adb2c918': 'FinOps',
  '/subscriptions/68f6b468-6614-42d5-9feb-72c39e1f68d4': '12K',
  '/subscriptions/9ae9ae68-441a-47bc-b987-3fc73a24bae8': 'CLIENTES-PRODUCCION',
};

export function subAccountName(id: string): string {
  return MAP[id] ?? id;
}

export function listKnownSubAccounts(): Array<{
  sub_account_id: string;
  sub_account_name: string;
}> {
  return Object.entries(MAP).map(([id, name]) => ({
    sub_account_id: id,
    sub_account_name: name,
  }));
}
