import { fabricQuery } from '../pool';

export async function listSubAccounts(): Promise<
  Array<{ sub_account_id: string; sub_account_name: string }>
> {
  return fabricQuery(`
    SELECT DISTINCT sub_account_id, sub_account_name
    FROM monthly_spend_fact
    ORDER BY sub_account_name
  `);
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
