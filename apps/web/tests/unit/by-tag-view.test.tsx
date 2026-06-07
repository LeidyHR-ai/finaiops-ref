import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { GovernanceTotals, MetricsByKey } from '@/server/services/tag-quality-metrics';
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

function makeGovernance(overrides: Partial<GovernanceTotals> = {}): GovernanceTotals {
  return {
    total: overrides.total ?? 0,
    governed: overrides.governed ?? 0,
    escaping: overrides.escaping ?? 0,
    excludedRequiredKeys: overrides.excludedRequiredKeys ?? [],
  };
}

/**
 * Returns the big pill block as `{ label, primary, secondary }` by anchoring
 * on the uppercase label (semantic marker — the cards below also use cifras
 * pero su label es el nombre de la key, no "Cobertura").
 *
 * Sprint 2: la pill grande ahora muestra $ cubierto como primario y
 * "$ sin cubrir · Z%" como secundario. La cifra primaria se ancla con
 * data-slot="coverage-number-primary".
 */
function readBigPill(labelText: string | RegExp): {
  label: string;
  primary: string;
  secondary: string;
} {
  const label = screen.getByText(labelText);
  const block = label.parentElement;
  if (!block) throw new Error('Big pill container not found');
  const primary = block.querySelector('[data-slot="coverage-number-primary"]');
  if (!primary) throw new Error('Big pill primary node not found');
  const secondary = primary.nextElementSibling;
  if (!secondary) throw new Error('Big pill secondary node not found');
  return {
    label: label.textContent ?? '',
    primary: primary.textContent ?? '',
    secondary: secondary.textContent ?? '',
  };
}

describe('ByTagView — pill grande siempre es el agregado del contrato cuando hay contrato', () => {
  it('sin selección + contrato firmado → muestra cobertura agregada del contrato', () => {
    render(
      <ByTagView
        byKey={[makeContractMetric({ key: 'Owner', cobertura: 0.75, costMonth: 1000 })]}
        contractKeyNames={['Owner']}
        selectedKey={null}
        currency="USD"
        nonContractMetric={null}
        governance={makeGovernance({ total: 1000, governed: 420, escaping: 580 })}
        hasContract={true}
        defaultExplorerKey={null}
      />,
    );

    const pill = readBigPill('Cobertura del contrato');
    expect(pill.label).toBe('Cobertura del contrato');
    expect(pill.primary).toBe('$420');
    expect(pill.secondary).toContain('$580');
    expect(pill.secondary).toContain('42%');
  });

  it('selección de key del contrato → pill SIGUE siendo el agregado del contrato (el drill-down va a la card de abajo)', () => {
    render(
      <ByTagView
        byKey={[makeContractMetric({ key: 'Owner', cobertura: 0.75, costMonth: 1000 })]}
        contractKeyNames={['Owner']}
        selectedKey="Owner"
        currency="USD"
        nonContractMetric={null}
        governance={makeGovernance({ total: 1000, governed: 420, escaping: 580 })}
        hasContract={true}
        defaultExplorerKey={null}
      />,
    );

    // Pill grande sigue siendo el agregado del contrato (42%), NO el 75% de Owner.
    const pill = readBigPill('Cobertura del contrato');
    expect(pill.primary).toBe('$420');
    expect(pill.secondary).toContain('42%');
    // El drill-down con el % de Owner (75%) está abajo en la ContractCard, no en la pill grande.
    expect(screen.queryByText('Cobertura de la etiqueta Owner')).not.toBeInTheDocument();
  });

  it('selección de key fuera del contrato → pill SIGUE siendo el agregado del contrato', () => {
    const nonContractMetric: NonContractMetric = { key: 'env', cobertura: 0.9, costMonth: 1000 };
    render(
      <ByTagView
        byKey={[makeContractMetric({ key: 'Owner', cobertura: 0.75, costMonth: 1000 })]}
        contractKeyNames={['Owner']}
        selectedKey="env"
        currency="USD"
        nonContractMetric={nonContractMetric}
        governance={makeGovernance({ total: 1000, governed: 420, escaping: 580 })}
        hasContract={true}
        defaultExplorerKey={null}
      />,
    );

    // La pill grande es el agregado del contrato (42%), NO el 90% de la key non-contract.
    const pill = readBigPill('Cobertura del contrato');
    expect(pill.primary).toBe('$420');
    expect(pill.secondary).toContain('42%');
    expect(screen.queryByText('Cobertura de la etiqueta env')).not.toBeInTheDocument();
  });

  it('sin contrato + key seleccionada → pill muestra esa key (no hay agregado de contrato a mostrar)', () => {
    const nonContractMetric: NonContractMetric = { key: 'env', cobertura: 0.5, costMonth: 1000 };
    render(
      <ByTagView
        byKey={[]}
        contractKeyNames={[]}
        selectedKey="env"
        currency="USD"
        nonContractMetric={nonContractMetric}
        governance={makeGovernance({ total: 2000, governed: 0, escaping: 2000 })}
        hasContract={false}
        defaultExplorerKey="env"
      />,
    );

    const pill = readBigPill('Cobertura de la etiqueta env');
    expect(pill.primary).toBe('$1,000');
    expect(pill.secondary).toContain('$1,000');
    expect(pill.secondary).toContain('50%');
  });
});
