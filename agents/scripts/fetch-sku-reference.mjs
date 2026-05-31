#!/usr/bin/env node
/**
 * Refresh agents/library/sku_reference.json desde Azure ARM API.
 *
 * Pre-requisito: `az login` ya autenticado contra el tenant correcto.
 * Cadence sugerida: mensual, o cuando sku_reference_orphans.sql devuelva filas.
 *
 * Uso:
 *   cd agents/scripts && node fetch-sku-reference.mjs
 *
 * Salida: agents/library/sku_reference.json (sobreescrito).
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const libDir = path.resolve(here, '..', 'library');
const outPath = path.join(libDir, 'sku_reference.json');
const region = process.env.AZURE_REGION || 'eastus';

console.log(`[fetch-sku-reference] Polling Azure ARM for VM SKUs in ${region}…`);
const raw = JSON.parse(
  execSync(`az vm list-skus --location ${region} --resource-type virtualMachines --all -o json`, {
    maxBuffer: 64 * 1024 * 1024,
  }).toString(),
);
console.log(`[fetch-sku-reference] ${raw.length} raw entries`);

const num = (v) => (v == null ? null : Number(v));
const skus = raw.map((s) => {
  const caps = Object.fromEntries((s.capabilities || []).map((c) => [c.name, c.value]));
  return {
    cloud_provider: 'azure',
    sku_id: s.name,
    family: s.family,
    vcpu_count: num(caps.vCPUs),
    vcpu_per_core: num(caps.vCPUsPerCore),
    memory_gb: num(caps.MemoryGB),
    storage_gb_local: caps.MaxResourceVolumeMB
      ? Math.round(Number(caps.MaxResourceVolumeMB) / 1024)
      : null,
    gpu_count: num(caps.GPUs) || 0,
    premium_io: caps.PremiumIO === 'True',
    confidential_compute: caps.ConfidentialComputingType || null,
  };
});

const seen = new Map();
for (const s of skus) if (!seen.has(s.sku_id)) seen.set(s.sku_id, s);
const deduped = Array.from(seen.values()).sort((a, b) => a.sku_id.localeCompare(b.sku_id));

// Diff vs snapshot previo (para detectar SKUs nuevos)
let added = [];
let removed = [];
if (fs.existsSync(outPath)) {
  const prev = JSON.parse(fs.readFileSync(outPath, 'utf8'));
  const prevIds = new Set((prev.skus || []).map((s) => s.sku_id));
  const newIds = new Set(deduped.map((s) => s.sku_id));
  added = deduped.filter((s) => !prevIds.has(s.sku_id)).map((s) => s.sku_id);
  removed = [...prevIds].filter((id) => !newIds.has(id));
}

const out = {
  schema_version: '1.0',
  cloud_provider: 'azure',
  source: `az vm list-skus --location ${region} --resource-type virtualMachines --all`,
  fetched_at: new Date().toISOString(),
  region_polled: region,
  count: deduped.length,
  notes:
    'Refrescar mensual con este script o cuando agents/library/sku_reference_orphans.sql devuelva filas.',
  skus: deduped,
};

fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(`[fetch-sku-reference] Wrote ${deduped.length} SKUs to ${outPath}`);
if (added.length || removed.length) {
  console.log(`[fetch-sku-reference] Diff vs snapshot anterior:`);
  if (added.length)
    console.log(
      `  + ${added.length} agregados: ${added.slice(0, 5).join(', ')}${added.length > 5 ? '…' : ''}`,
    );
  if (removed.length)
    console.log(
      `  - ${removed.length} removidos: ${removed.slice(0, 5).join(', ')}${removed.length > 5 ? '…' : ''}`,
    );
} else {
  console.log(`[fetch-sku-reference] Sin cambios vs snapshot anterior.`);
}
