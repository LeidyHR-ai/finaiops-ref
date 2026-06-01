import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { MetricsByKey } from '@/server/services/tag-quality-metrics';
import {
  ByTagView,
  type NonContractMetric,
} from '@/app/(dashboard)/tag-quality/coverage/_components/by-tag-view';

// The dropdown is a client component that depends on nuqs (useQueryStates) and
// fires a `fetch` to /api/tag-contract/detected-tags on mount. Neither is wired
// up in this unit-test environment, so we stub it out — the bug we are testing
// lives entirely in the big pill above the dropdown.
vi.mock('@/components/tag-quality/coverage-key-dropdown', () => ({
  CoverageKeyDropdown: () => null,
}));

function makeContractMetric(overrides: Partial<MetricsByKey> & { key: string }): MetricsByKey {
  return {
    key: overrides.key,
    isRequired: overrides.isRequired ?? true,
    hasValues: overrides.hasValues ?? true,
    calidad: overrides.calidad ?? null,
    cobertura: overrides.cobertura ?? 0,
    costMonth: overrides.costMonth ?? 0,
    costNoPresent: overrides.costNoPresent ?? 0,
  };
}

/**
 * Returns the big pill block as a tuple of `[label, percent]` by anchoring on
 * the uppercase label, which is the unique semantic marker for the pill
 * (the cards below use lowercase "Cobertura-key").
 */
function readBigPill(labelText: string | RegExp): { label: string; percent: string } {
  const label = screen.getByText(labelText);
  const pill = label.parentElement;
  if (!pill) throw new Error('Big pill container not found');
  const percentNode = pill.querySelector('.text-4xl');
  if (!percentNode) throw new Error('Big pill percent node (.text-4xl) not found');
  return { label: label.textContent ?? '', percent: percentNode.textContent ?? '' };
}

describe('ByTagView — pill grande respeta selección', () => {
  it('sin selección + contrato firmado → muestra cobertura agregada del contrato', () => {
    render(
      <ByTagView
        byKey={[makeContractMetric({ key: 'Owner', cobertura: 0.75, costMonth: 1000 })]}
        contractKeyNames={['Owner']}
        selectedKey={null}
        currency="USD"
        nonContractMetric={null}
        coberturaContrato={0.42}
        hasContract={true}
        defaultExplorerKey={null}
      />,
    );

    const pill = readBigPill('Cobertura del contrato');
    expect(pill.percent).toBe('42%');
    expect(pill.label).toBe('Cobertura del contrato');
  });

  it('selección de key del contrato → pill cambia a esa key (no a la agregada)', () => {
    render(
      <ByTagView
        byKey={[makeContractMetric({ key: 'Owner', cobertura: 0.75, costMonth: 1000 })]}
        contractKeyNames={['Owner']}
        selectedKey="Owner"
        currency="USD"
        nonContractMetric={null}
        coberturaContrato={0.42}
        hasContract={true}
        defaultExplorerKey={null}
      />,
    );

    expect(screen.queryByText('Cobertura del contrato')).not.toBeInTheDocument();
    const pill = readBigPill('Cobertura de Owner');
    expect(pill.percent).toBe('75%');
    expect(pill.label).toBe('Cobertura de Owner');
  });

  it('selección de key fuera del contrato → pill muestra cobertura de la non-contract key', () => {
    const nonContractMetric: NonContractMetric = { key: 'env', cobertura: 0.9, costMonth: 1000 };
    render(
      <ByTagView
        byKey={[makeContractMetric({ key: 'Owner', cobertura: 0.75, costMonth: 1000 })]}
        contractKeyNames={['Owner']}
        selectedKey="env"
        currency="USD"
        nonContractMetric={nonContractMetric}
        coberturaContrato={0.42}
        hasContract={true}
        defaultExplorerKey={null}
      />,
    );

    expect(screen.queryByText('Cobertura del contrato')).not.toBeInTheDocument();
    const pill = readBigPill('Cobertura de env');
    expect(pill.percent).toBe('90%');
    expect(pill.label).toBe('Cobertura de env');
  });
});
