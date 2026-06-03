// apps/web/tests/unit/evolution-view.test.tsx
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { EvolutionResult } from '@/server/services/tag-quality-evolution';

// `mode` is read by the component to switch between agg/per-sub. The per-sub
// test below relies on the mock returning a non-empty `mode` value, so we
// surface a settable shape here.
let __mockParams: Record<string, unknown> = {};
vi.mock('nuqs', () => ({
  useQueryState: () => [null, vi.fn()],
  useQueryStates: () => [__mockParams, vi.fn()],
  parseAsString: { withDefault: () => ({}) },
}));

vi.mock('@/components/tag-quality/coverage-key-dropdown', () => ({
  CoverageKeyDropdown: () => <div data-testid="key-dropdown" />,
}));

vi.mock('recharts', async () => {
  const Stub = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    LineChart: Stub,
    Line: () => null,
    CartesianGrid: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
    Legend: () => null,
    ResponsiveContainer: Stub,
  };
});

import { EvolutionView } from '@/app/(dashboard)/tag-quality/coverage/_components/evolution-view';

const aggResult: EvolutionResult = {
  series: [
    {
      points: [
        { periodStart: '2026-05-01', periodLabel: 'may 2026', cobertura: 0.85, costTotal: 1000 },
        { periodStart: '2026-06-01', periodLabel: 'jun 2026', cobertura: 0.9, costTotal: 1100 },
      ],
    },
  ],
  kpisAgg: { current: 0.9, vsPrevious: 0.05, vsRangeStart: 0.05 },
  warnings: [],
};

describe('EvolutionView', () => {
  it('renderiza KPIs agg con porcentajes', () => {
    __mockParams = { mode: 'agg' };
    render(
      <EvolutionView
        result={aggResult}
        contractKeyNames={['Owner']}
        hasContract={true}
        defaultExplorerKey="Owner"
      />,
    );
    expect(screen.getByText(/90%/)).toBeTruthy();
    // vsPrevious y vsRangeStart son ambos 0.05 → "+5 pp" aparece dos veces;
    // basta con verificar que al menos uno se rendea.
    expect(screen.getAllByText(/\+5 pp/).length).toBeGreaterThan(0);
  });

  it('renderiza tabla con nombre de sub (no UUID) cuando mode per-sub', () => {
    __mockParams = { mode: 'per-sub' };
    const perSubResult: EvolutionResult = {
      series: [
        { subId: 'uuid-a', subName: 'TI724-PRODUCCION', points: [] },
        { subId: 'uuid-b', subName: 'FinOps', points: [] },
      ],
      kpisPerSub: [
        {
          subId: 'uuid-a',
          subName: 'TI724-PRODUCCION',
          current: 0.91,
          vsPrevious: 0.01,
          vsRangeStart: 0.08,
        },
        {
          subId: 'uuid-b',
          subName: 'FinOps',
          current: 0.55,
          vsPrevious: 0.03,
          vsRangeStart: -0.02,
        },
      ],
      warnings: [],
    };
    render(
      <EvolutionView
        result={perSubResult}
        contractKeyNames={['Owner']}
        hasContract={true}
        defaultExplorerKey="Owner"
      />,
    );
    // Tabla renderiza el nombre, no el UUID.
    expect(screen.getByText('TI724-PRODUCCION')).toBeTruthy();
    expect(screen.getByText('FinOps')).toBeTruthy();
    expect(screen.queryByText('uuid-a')).toBeNull();
    expect(screen.queryByText('uuid-b')).toBeNull();
    expect(screen.getByText(/91%/)).toBeTruthy();
    expect(screen.getByText(/-2 pp/)).toBeTruthy();
  });

  it('renderiza warning de auto-clamp', () => {
    __mockParams = { mode: 'agg' };
    const clamped: EvolutionResult = {
      ...aggResult,
      warnings: ['Granularidad daily limitada a 35 días'],
      clampedRange: { requested: '12m', effective: '1m' },
    };
    render(
      <EvolutionView
        result={clamped}
        contractKeyNames={['Owner']}
        hasContract={true}
        defaultExplorerKey="Owner"
      />,
    );
    expect(screen.getByText(/limitada a 35 días/i)).toBeTruthy();
  });

  it('muestra "—" cuando KPI agg es null (contrato sin values usables)', () => {
    __mockParams = { mode: 'agg' };
    const nullResult: EvolutionResult = {
      series: [
        {
          points: [
            { periodStart: '2026-06-01', periodLabel: 'jun 2026', cobertura: null, costTotal: 0 },
          ],
        },
      ],
      kpisAgg: { current: null, vsPrevious: null, vsRangeStart: null },
      warnings: [],
    };
    render(
      <EvolutionView
        result={nullResult}
        contractKeyNames={['Owner']}
        hasContract={true}
        defaultExplorerKey="Owner"
      />,
    );
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('renderiza banner "filtro sub ignorado" cuando subFilterIgnored=true', () => {
    __mockParams = { mode: 'per-sub' };
    render(
      <EvolutionView
        result={aggResult}
        contractKeyNames={['Owner']}
        hasContract={true}
        defaultExplorerKey="Owner"
        subFilterIgnored={true}
      />,
    );
    expect(screen.getByText(/filtro de sub no aplica/i)).toBeTruthy();
  });

  it('NO renderiza banner "filtro sub ignorado" cuando subFilterIgnored=false', () => {
    __mockParams = { mode: 'per-sub' };
    render(
      <EvolutionView
        result={aggResult}
        contractKeyNames={['Owner']}
        hasContract={true}
        defaultExplorerKey="Owner"
        subFilterIgnored={false}
      />,
    );
    expect(screen.queryByText(/filtro de sub no aplica/i)).toBeNull();
  });
});
