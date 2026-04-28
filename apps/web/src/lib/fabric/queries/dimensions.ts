import { fabricQuery } from '../pool';
import { listKnownSubAccounts } from '../sub-account-map';

export async function listSubAccounts(): Promise<
  Array<{ sub_account_id: string; sub_account_name: string }>
> {
  // sub_account_name only lives in silver_focus_cost (heavy table). We use the
  // hardcoded map for Fase 0 single-tenant; refresh by editing sub-account-map.ts.
  return Promise.resolve(listKnownSubAccounts());
}

export async function listServices(): Promise<
  Array<{ service_name: string; service_category: string }>
> {
  return fabricQuery(`
    SELECT DISTINCT service_name, service_category
    FROM monthly_spend_fact
    ORDER BY service_category, service_name
  `);
}

export async function listCurrencies(): Promise<string[]> {
  const r = await fabricQuery<{ billing_currency: string }>(`
    SELECT DISTINCT billing_currency FROM monthly_spend_fact ORDER BY billing_currency
  `);
  return r.map((x) => x.billing_currency);
}
