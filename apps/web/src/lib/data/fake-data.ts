/**
 * Realistic-shaped fake data for local development without a live Fabric connection.
 * Activated via USE_FAKE_DATA=true. Production uses the real Fabric adapter.
 *
 * Numbers approximate the data layer documented in data-context-for-frontend.md
 * (3 subs Azure, ~3 months feb-abr 2026).
 */

const SUBS = [
  { sub_account_id: 'sub-finops', sub_account_name: 'FinOps' },
  { sub_account_id: 'sub-12k', sub_account_name: '12K' },
  { sub_account_id: 'sub-clientes', sub_account_name: 'CLIENTES-PRODUCCION' },
];

const SERVICES = [
  { service_name: 'Storage', service_category: 'Storage' },
  { service_name: 'Virtual Machines', service_category: 'Compute' },
  { service_name: 'Azure Kubernetes Service', service_category: 'Containers' },
  { service_name: 'SQL Database', service_category: 'Databases' },
  { service_name: 'Application Gateway', service_category: 'Networking' },
  { service_name: 'Log Analytics', service_category: 'Monitoring' },
  { service_name: 'API Management', service_category: 'Integration' },
  { service_name: 'Service Bus', service_category: 'Integration' },
  { service_name: 'Key Vault', service_category: 'Security' },
  { service_name: 'Cosmos DB', service_category: 'Databases' },
];

function pseudoRandom(seed: number): number {
  const x = Math.sin(seed) * 10_000;
  return x - Math.floor(x);
}

function dateAddDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + days);
  return r;
}

export interface FakeDailySpend {
  charge_period_start: Date;
  sub_account_id: string;
  sub_account_name: string;
  service_name: string;
  service_category: string;
  region: string;
  charge_category: string;
  billing_currency: string;
  total_billed: number;
}

export function fakeDailySpend(daysBack = 90): FakeDailySpend[] {
  const today = new Date();
  const rows: FakeDailySpend[] = [];
  for (let i = daysBack; i >= 0; i--) {
    const day = dateAddDays(today, -i);
    for (let s = 0; s < SUBS.length; s++) {
      for (let svc = 0; svc < SERVICES.length; svc++) {
        const seed = i * 100 + s * 10 + svc;
        const base = 30 + svc * 8 + s * 12;
        const noise = pseudoRandom(seed) * 40;
        const value = Math.round((base + noise) * 100) / 100;
        rows.push({
          charge_period_start: day,
          sub_account_id: SUBS[s]!.sub_account_id,
          sub_account_name: SUBS[s]!.sub_account_name,
          service_name: SERVICES[svc]!.service_name,
          service_category: SERVICES[svc]!.service_category,
          region: 'eastus',
          charge_category: 'Usage',
          billing_currency: 'USD',
          total_billed: value,
        });
      }
    }
  }
  return rows;
}

export interface FakeMonthlyByService {
  service_name: string;
  total: number;
}

export function fakeTopServicesThisMonth(): FakeMonthlyByService[] {
  return SERVICES.map((s, i) => {
    const seed = i * 7;
    const total = Math.round((1500 + pseudoRandom(seed) * 7000) * 100) / 100;
    return { service_name: s.service_name, total };
  })
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);
}

export function fakeMoMComparison() {
  const current = 18_450.32;
  const previous = 16_120.18;
  const deltaPct = ((current - previous) / previous) * 100;
  return { current, previous, deltaPct };
}

export interface FakeAnomaly {
  charge_period_start: Date;
  sub_account_id: string;
  sub_account_name: string;
  service_name: string;
  billed_cost: number;
  baseline_30d: number;
  z_score: number;
}

export function fakeAnomalies(): FakeAnomaly[] {
  const today = new Date();
  const data: FakeAnomaly[] = [
    { offset: 1, sub: 0, svc: 'Storage', cost: 1850, base: 320, z: 5.6 },
    { offset: 2, sub: 2, svc: 'Virtual Machines', cost: 980, base: 480, z: 3.8 },
    { offset: 3, sub: 1, svc: 'Cosmos DB', cost: 450, base: 180, z: 4.1 },
    { offset: 4, sub: 0, svc: 'Application Gateway', cost: 220, base: 95, z: 2.9 },
    { offset: 5, sub: 2, svc: 'API Management', cost: 410, base: 250, z: 2.3 },
    { offset: 6, sub: 1, svc: 'Log Analytics', cost: 760, base: 350, z: 3.4 },
    { offset: 7, sub: 0, svc: 'Service Bus', cost: 130, base: 70, z: 2.7 },
  ].map((d) => {
    const sub = SUBS[d.sub]!;
    return {
      charge_period_start: dateAddDays(today, -d.offset),
      sub_account_id: sub.sub_account_id,
      sub_account_name: sub.sub_account_name,
      service_name: d.svc,
      billed_cost: d.cost,
      baseline_30d: d.base,
      z_score: d.z,
    };
  });
  return data;
}

export interface FakeTagSpend {
  charge_period_start: Date;
  tag_key: string;
  tag_value: string;
  total_cost: number;
  resource_count: number;
}

export function fakeTagSpend(tagKey = 'Application_Service'): FakeTagSpend[] {
  const period = new Date();
  period.setUTCDate(1);
  const apps = ['ERP', 'CRM', 'Billing', 'DataLake', 'IAM', 'Marketing', 'Reporting'];
  const variations = ['ERP', 'erp', 'Erp']; // intentional consistency-issues sample
  const rows: FakeTagSpend[] = [];

  if (tagKey === 'Application_Service') {
    apps.forEach((app, i) => {
      rows.push({
        charge_period_start: period,
        tag_key: tagKey,
        tag_value: app,
        total_cost: Math.round((4500 - i * 380) * 100) / 100,
        resource_count: 18 + i * 5,
      });
    });
    variations.slice(1).forEach((v, i) => {
      rows.push({
        charge_period_start: period,
        tag_key: tagKey,
        tag_value: v,
        total_cost: Math.round((180 - i * 40) * 100) / 100,
        resource_count: 3 + i,
      });
    });
  } else if (tagKey === 'Environment') {
    [
      ['production', 8800, 120],
      ['Production', 1200, 18],
      ['prod', 700, 10],
      ['stage', 950, 14],
      ['staging', 380, 6],
      ['dev', 540, 22],
    ].forEach(([v, c, n]) => {
      rows.push({
        charge_period_start: period,
        tag_key: tagKey,
        tag_value: String(v),
        total_cost: Number(c),
        resource_count: Number(n),
      });
    });
  }

  // _untagged_ bucket — mismo formato que prod: tag_key sentinel, tag_value vacío.
  // Cualquier consumidor que filtre por tag_value === '_untagged_' es bug (filter
  // debe ser por tag_key === '_untagged_'). Ver apps/web/src/lib/config/tags.ts.
  rows.push({
    charge_period_start: period,
    tag_key: '_untagged_',
    tag_value: '',
    total_cost: 1480,
    resource_count: 32,
  });

  return rows;
}

export function fakeSubAccounts() {
  return SUBS;
}
