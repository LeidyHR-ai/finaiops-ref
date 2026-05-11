/**
 * Hardcoded sub_account_id → human name. The fact tables only have
 * sub_account_id; sub_account_name lives in silver_focus_cost. Rather
 * than join the heavy silver table for every read, we cache the mapping
 * at module level.
 *
 * If a new sub is onboarded, add it here and rebuild. In Fase 1 multi-tenant,
 * this becomes a `tenants` table in Postgres.
 */
const MAP: Record<string, string> = {
  '/subscriptions/99583ee4-7198-4398-a886-2733adb2c918': 'FinOps',
  '/subscriptions/68f6b468-6614-42d5-9feb-72c39e1f68d4': '12K',
  '/subscriptions/9ae9ae68-441a-47bc-b987-3fc73a24bae8': 'CLIENTES-PRODUCCION',
  '/subscriptions/520747ec-4e9d-4031-99f4-e4b4ae750bae': 'TI724-PRODUCCION',
  '/subscriptions/c7e85eaa-6ca4-44ab-9af5-b97fbb6e1d8b': 'TI724-PRUEBAS',
  '/subscriptions/40e29a37-2c79-4947-bb75-4a29faf520dd': 'TI724-AI-PRODUCCION',
  '/subscriptions/258723d2-da64-4ec5-a36d-ef94a7aab5d5': 'TI724-AI-PRUEBAS',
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
