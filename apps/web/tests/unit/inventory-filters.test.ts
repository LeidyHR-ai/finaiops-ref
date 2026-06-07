import { describe, it, expect } from 'vitest';
import {
  isUntagged,
  isStoppedPaying,
  isOverOneYear,
  isNewThisMonth,
  getTopCostIds,
  applyFilters,
  getFreshnessLevel,
  DAY_MS,
} from '@/lib/inventory/filters';
import type { InventoryRow } from '@/lib/inventory/types';

// Reference timestamp anclado para tests deterministas. NOW_MS = 2026-06-07T12:00:00Z.
// Construído via Date.UTC para evitar timezone drift; las fechas que dependen de
// `new Date(year, month, 1)` (isNewThisMonth) usan año/mes derivados del mismo
// timestamp para que coincidan con la zona horaria del runner.
const NOW_MS = Date.UTC(2026, 5, 7, 12, 0, 0);
const NOW_DATE = new Date(NOW_MS);

function makeRow(overrides: Partial<InventoryRow> = {}): InventoryRow {
  const base: InventoryRow = {
    resourceId: 'test-id',
    name: 'test-vm',
    type: 'microsoft.compute/virtualmachines',
    typeFriendly: 'VM',
    serviceCategory: 'Compute',
    sku: 'D2s_v3',
    subscriptionId: 'sub1',
    subscriptionName: 'PROD',
    resourceGroup: 'rg-test',
    location: 'eastus2',
    powerState: 'running',
    provisioningState: null,
    state: 'running',
    createdAt: new Date(NOW_MS - 100 * DAY_MS),
    ageDays: 100,
    tags: { Application_Service: 'app1', Environment: 'prod' },
    appTag: 'app1',
    envTag: 'prod',
    mtdCost: 100,
    prevMonthCost: 90,
    tcoCost: 10000,
    stillExists: true,
    lastSyncedAt: new Date(NOW_MS),
  };
  return { ...base, ...overrides };
}

describe('isUntagged', () => {
  it('app vacío Y env presente -> true', () => {
    expect(isUntagged(makeRow({ appTag: null, envTag: 'prod' }))).toBe(true);
  });

  it('app presente Y env vacío -> true', () => {
    expect(isUntagged(makeRow({ appTag: 'app1', envTag: null }))).toBe(true);
  });

  it('ambos presentes -> false', () => {
    expect(isUntagged(makeRow({ appTag: 'app1', envTag: 'prod' }))).toBe(false);
  });

  it('ambos null -> true', () => {
    expect(isUntagged(makeRow({ appTag: null, envTag: null }))).toBe(true);
  });

  it("appTag '' empty string -> true", () => {
    expect(isUntagged(makeRow({ appTag: '', envTag: 'prod' }))).toBe(true);
  });
});

describe('isStoppedPaying', () => {
  it("powerState 'stopped' mtd 100 -> true", () => {
    expect(isStoppedPaying(makeRow({ powerState: 'stopped', mtdCost: 100 }))).toBe(true);
  });

  it("powerState 'deallocated' mtd 50 -> true", () => {
    expect(isStoppedPaying(makeRow({ powerState: 'deallocated', mtdCost: 50 }))).toBe(true);
  });

  it("powerState 'running' mtd 100 -> false", () => {
    expect(isStoppedPaying(makeRow({ powerState: 'running', mtdCost: 100 }))).toBe(false);
  });

  it("powerState 'stopped' mtd 0 -> false", () => {
    expect(isStoppedPaying(makeRow({ powerState: 'stopped', mtdCost: 0 }))).toBe(false);
  });

  it("powerState 'PowerState/stopped' mtd 10 -> true (prefix variant)", () => {
    expect(isStoppedPaying(makeRow({ powerState: 'PowerState/stopped', mtdCost: 10 }))).toBe(true);
  });
});

describe('isOverOneYear', () => {
  it('createdAt 400 días atrás stillExists true -> true', () => {
    const row = makeRow({
      createdAt: new Date(NOW_MS - 400 * DAY_MS),
      stillExists: true,
    });
    expect(isOverOneYear(row, NOW_MS)).toBe(true);
  });

  it('createdAt 30 días atrás -> false', () => {
    const row = makeRow({
      createdAt: new Date(NOW_MS - 30 * DAY_MS),
      stillExists: true,
    });
    expect(isOverOneYear(row, NOW_MS)).toBe(false);
  });

  it('createdAt null -> false', () => {
    const row = makeRow({ createdAt: null, stillExists: true });
    expect(isOverOneYear(row, NOW_MS)).toBe(false);
  });

  it('createdAt 400 días atrás stillExists false -> false', () => {
    const row = makeRow({
      createdAt: new Date(NOW_MS - 400 * DAY_MS),
      stillExists: false,
    });
    expect(isOverOneYear(row, NOW_MS)).toBe(false);
  });
});

describe('isNewThisMonth', () => {
  // isNewThisMonth usa `new Date(year, month, 1)` (local time). Derivamos year/
  // month del NOW_DATE local para que el monthStart coincida con la zona del
  // runner. Sin esto, en zonas UTC- el "now" UTC del 7-junio podría leerse como
  // 6-junio local y mover monthStart un mes atrás.
  const localYear = NOW_DATE.getFullYear();
  const localMonth = NOW_DATE.getMonth();

  it('createdAt fecha actual -> true', () => {
    const row = makeRow({ createdAt: NOW_DATE });
    expect(isNewThisMonth(row, NOW_DATE)).toBe(true);
  });

  it('createdAt primer día mes actual -> true', () => {
    const firstDay = new Date(localYear, localMonth, 1, 0, 1, 0);
    const row = makeRow({ createdAt: firstDay });
    expect(isNewThisMonth(row, NOW_DATE)).toBe(true);
  });

  it('createdAt 1 mes atrás -> false', () => {
    const lastMonth = new Date(localYear, localMonth - 1, 15);
    const row = makeRow({ createdAt: lastMonth });
    expect(isNewThisMonth(row, NOW_DATE)).toBe(false);
  });

  it('createdAt null -> false', () => {
    const row = makeRow({ createdAt: null });
    expect(isNewThisMonth(row, NOW_DATE)).toBe(false);
  });
});

describe('getTopCostIds', () => {
  it('15 rows mtd distinto -> Set 10 top ids correctos', () => {
    const rows = Array.from({ length: 15 }, (_, i) =>
      makeRow({ resourceId: `id-${i}`, mtdCost: i + 1 }),
    );
    const top = getTopCostIds(rows, 10);
    expect(top.size).toBe(10);
    // Top 10 son los mtdCost más altos: i=14..5 → ids 14..5
    for (let i = 5; i <= 14; i++) {
      expect(top.has(`id-${i}`)).toBe(true);
    }
    // Los 5 más bajos NO deben estar
    for (let i = 0; i < 5; i++) {
      expect(top.has(`id-${i}`)).toBe(false);
    }
  });

  it('5 rows total n=10 -> Set con los 5', () => {
    const rows = Array.from({ length: 5 }, (_, i) =>
      makeRow({ resourceId: `id-${i}`, mtdCost: i * 10 }),
    );
    const top = getTopCostIds(rows, 10);
    expect(top.size).toBe(5);
    for (let i = 0; i < 5; i++) {
      expect(top.has(`id-${i}`)).toBe(true);
    }
  });
});

describe('applyFilters', () => {
  const baseFilters = {
    subscription: null,
    serviceCategory: null,
    search: '',
    chips: [],
  } as const;

  it("chip 'untagged' filtra", () => {
    const tagged = makeRow({ resourceId: 'tagged', appTag: 'a', envTag: 'p' });
    const untagged = makeRow({ resourceId: 'untagged', appTag: null, envTag: 'p' });
    const out = applyFilters([tagged, untagged], { ...baseFilters, chips: ['untagged'] });
    expect(out).toHaveLength(1);
    expect(out[0]!.resourceId).toBe('untagged');
  });

  it("search 'foo' filtra case insensitive", () => {
    const a = makeRow({ resourceId: 'r1', name: 'My-FOO-VM', resourceGroup: 'rg' });
    const b = makeRow({ resourceId: 'r2', name: 'other-vm', resourceGroup: 'rg' });
    const out = applyFilters([a, b], { ...baseFilters, search: 'foo' });
    expect(out).toHaveLength(1);
    expect(out[0]!.resourceId).toBe('r1');
  });

  it("subscription 'PROD' filtra", () => {
    const prod = makeRow({ resourceId: 'p1', subscriptionId: 'PROD' });
    const dev = makeRow({ resourceId: 'd1', subscriptionId: 'DEV' });
    const out = applyFilters([prod, dev], { ...baseFilters, subscription: 'PROD' });
    expect(out).toHaveLength(1);
    expect(out[0]!.resourceId).toBe('p1');
  });

  it('múltiples chips AND combinan', () => {
    // untagged + stopped-paying: row debe cumplir AMBOS.
    const both = makeRow({
      resourceId: 'both',
      appTag: null,
      envTag: 'p',
      powerState: 'stopped',
      mtdCost: 50,
    });
    const onlyUntagged = makeRow({
      resourceId: 'only-untagged',
      appTag: null,
      envTag: 'p',
      powerState: 'running',
      mtdCost: 50,
    });
    const onlyStopped = makeRow({
      resourceId: 'only-stopped',
      appTag: 'a',
      envTag: 'p',
      powerState: 'stopped',
      mtdCost: 50,
    });
    const out = applyFilters([both, onlyUntagged, onlyStopped], {
      ...baseFilters,
      chips: ['untagged', 'stopped-paying'],
    });
    expect(out).toHaveLength(1);
    expect(out[0]!.resourceId).toBe('both');
  });
});

describe('getFreshnessLevel', () => {
  it("diff 0 min -> 'fresh'", () => {
    expect(getFreshnessLevel(NOW_DATE, NOW_DATE)).toBe('fresh');
  });

  it("diff 2h59m -> 'fresh'", () => {
    const lastSync = new Date(NOW_MS - (2 * 60 * 60 * 1000 + 59 * 60 * 1000));
    expect(getFreshnessLevel(lastSync, NOW_DATE)).toBe('fresh');
  });

  it("diff 3h exacto -> 'aging'", () => {
    const lastSync = new Date(NOW_MS - 3 * 60 * 60 * 1000);
    expect(getFreshnessLevel(lastSync, NOW_DATE)).toBe('aging');
  });

  it("diff 12h exacto -> 'stale'", () => {
    const lastSync = new Date(NOW_MS - 12 * 60 * 60 * 1000);
    expect(getFreshnessLevel(lastSync, NOW_DATE)).toBe('stale');
  });
});
