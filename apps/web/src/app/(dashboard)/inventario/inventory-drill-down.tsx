'use client';

import { ChevronUp, ChevronDown, X } from 'lucide-react';

import type { InventoryRow } from '@/lib/inventory/types';

/**
 * Props del side panel de drill-down de Inventario.
 *
 * `row` viene de la fila clickeada en `InventoryTable`. `null` cierra el panel
 * (el componente retorna `null` en ese caso — no hay overlay residual).
 *
 * `onPrev` / `onNext` permiten recorrer la lista filtrada sin volver a la
 * tabla; el caller resuelve la lógica de "siguiente/anterior según el orden
 * visible" (la grid puede estar paginada, top-cost, etc.).
 */
interface InventoryDrillDownProps {
  row: InventoryRow | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

/**
 * Tenant ID de TI724 en Microsoft Entra. Hardcoded por ahora — se construye
 * el deep-link al portal en el footer del panel.
 *
 * TODO multi-tenant: pasar `tenantDomain` (o `tenantId`) desde la sesión del
 * usuario cuando el producto soporte múltiples clientes.
 */
const AZURE_TENANT_ID = '0794e87e-5c66-4a45-a83d-6c775a893785';

/**
 * Formatter de USD con 0 decimales. Es la convención de la UI: cifras
 * monetarias en USD sin centavos (FinOps lead lee miles/millones, no
 * cuartos de dólar). Para columnas que necesiten centavos en el futuro,
 * declarar un formatter separado — no parametrizar este.
 */
const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

function formatUsd(value: number): string {
  return usdFormatter.format(value);
}

/**
 * Costo promedio diario aproximado a partir de MTD. 30 es una constante
 * deliberada: no usamos el día-del-mes actual porque el MTD ya está sesgado
 * por días recién pasados (un recurso nuevo el día 28 daría $/día absurdo
 * dividiendo por 2). El número final es referencial — la card lo declara como
 * `$/dia` sin pretensión de precisión.
 */
function formatDailyAverage(mtdCost: number): string {
  if (!Number.isFinite(mtdCost) || mtdCost <= 0) return '—';
  return formatUsd(mtdCost / 30);
}

/**
 * Lee `properties_blob` de una row sin romper el contrato del tipo público
 * `InventoryRow` (que no expone el campo). El blob existe en la fila cruda
 * de `azure_inventory` (jsonb) — se usa solo para drill-down visual. Si no
 * está presente, retornamos `{}` y el `<pre>` muestra `{}` literal.
 *
 * Cuando se exponga `propertiesBlob` en `InventoryRow`, reemplazar esta
 * función por acceso directo.
 */
function readPropertiesBlob(row: InventoryRow): Record<string, unknown> {
  const blob = (row as unknown as { properties_blob?: unknown }).properties_blob;
  if (blob && typeof blob === 'object') {
    return blob as Record<string, unknown>;
  }
  return {};
}

function InventoryDrillDown({ row, onClose, onPrev, onNext }: InventoryDrillDownProps) {
  if (!row) return null;

  const tagEntries = Object.entries(row.tags ?? {});
  const propertiesBlob = readPropertiesBlob(row);
  const portalUrl = `https://portal.azure.com/#@${AZURE_TENANT_ID}/resource${row.resourceId}/overview`;

  return (
    <aside
      role="dialog"
      aria-label={`Detalle del recurso ${row.name}`}
      className="bg-background border-border fixed inset-y-0 right-0 z-50 w-full overflow-y-auto border-l md:w-1/2 lg:w-[640px]"
    >
      <header className="bg-background border-border sticky top-0 flex items-center justify-between border-b p-4">
        <span className="font-mono text-base font-semibold">{row.name}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Recurso anterior"
            className="hover:bg-muted text-muted-foreground hover:text-foreground rounded-md p-2"
          >
            <ChevronUp className="size-4" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Recurso siguiente"
            className="hover:bg-muted text-muted-foreground hover:text-foreground rounded-md p-2"
          >
            <ChevronDown className="size-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel"
            className="hover:bg-muted text-muted-foreground hover:text-foreground rounded-md p-2"
          >
            <X className="size-4" />
          </button>
        </div>
      </header>

      <section className="p-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="text-muted-foreground text-xs tracking-wide uppercase">Edad</dt>
            <dd className="font-mono tabular-nums">
              {row.ageDays !== null ? `${row.ageDays} dias` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs tracking-wide uppercase">Estado</dt>
            <dd>{row.state ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs tracking-wide uppercase">TCO</dt>
            <dd className="font-mono tabular-nums">{formatUsd(row.tcoCost)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs tracking-wide uppercase">MTD</dt>
            <dd className="font-mono tabular-nums">{formatUsd(row.mtdCost)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs tracking-wide uppercase">$/dia</dt>
            <dd className="font-mono tabular-nums">{formatDailyAverage(row.mtdCost)}</dd>
          </div>
        </dl>
      </section>

      <section className="border-border border-t p-4">
        <h3 className="text-muted-foreground text-xs tracking-wide uppercase">Tags</h3>
        {tagEntries.length === 0 ? (
          <p className="text-muted-foreground mt-2 text-sm">Sin tags</p>
        ) : (
          <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 text-sm">
            {tagEntries.map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="font-medium">{key}</dt>
                <dd className="font-mono break-all">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <a href="/tag-quality/contract/edit" className="text-primary mt-3 inline-block text-sm">
          Editar tags en Tag Quality →
        </a>
      </section>

      <section className="border-border border-t p-4">
        <h3 className="text-muted-foreground text-xs tracking-wide uppercase">
          Costo diario (90 dias)
        </h3>
        <div className="bg-muted/30 text-muted-foreground mt-2 flex h-48 items-center justify-center rounded-md text-sm">
          Grafico de costo — pendiente data del Container Apps Job sync
        </div>
        {/* V2: Recharts line chart usando charge-level data de silver_focus_cost. */}
      </section>

      <section className="border-border border-t p-4">
        <details>
          <summary className="text-muted-foreground cursor-pointer text-xs tracking-wide uppercase">
            Properties
          </summary>
          <pre className="bg-muted/30 mt-2 max-h-64 overflow-x-auto rounded p-3 text-xs">
            {JSON.stringify(propertiesBlob, null, 2)}
          </pre>
        </details>
      </section>

      <footer className="border-border border-t p-4">
        {/* TODO multi-tenant: pasar tenantDomain desde sesion. */}
        <a
          href={portalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary text-sm underline"
        >
          Abrir en Azure Portal →
        </a>
      </footer>
    </aside>
  );
}

export default InventoryDrillDown;
