import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

// Sprint 2.5 (M17): wizard recibe ?prefill=<keyname> y debe (a) agregar
// la key si no estaba, (b) ignorar silenciosamente chars peligrosos, (c)
// no duplicar si la key ya estaba en initialKeys.

const searchParamsMock = new Map<string, string>();
const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
  useSearchParams: () => ({
    get: (k: string) => searchParamsMock.get(k) ?? null,
  }),
}));

// El fetch del wizard se dispara al mount: detected-tags (M25 state machine)
// + el debounce de estimate-governance (M18). Mockear ambos para que el test
// no toque la red ni espere timers.
const fetchMock = vi.fn(async (input: string | URL | Request) => {
  const url = typeof input === 'string' ? input : input.toString();
  if (url.includes('/api/tag-contract/detected-tags')) {
    return new Response(JSON.stringify({ detected: [] }), { status: 200 });
  }
  if (url.includes('/api/tag-contract/estimate-governance')) {
    return new Response(JSON.stringify({ governed: 0, total: 0 }), { status: 200 });
  }
  return new Response('not found', { status: 404 });
});

beforeEach(() => {
  searchParamsMock.clear();
  pushMock.mockReset();
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  // scrollIntoView no existe en happy-dom; el wizard la invoca tras prefill
  // existente y crashearía sin este stub.
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = function () {};
  }
});

describe('ContractWizard — prefill via ?prefill= (Sprint 2.5 M17)', () => {
  it('agrega la key cuando NO estaba en initialKeys', async () => {
    searchParamsMock.set('prefill', 'CostCenter');
    const { ContractWizard } = await import('../../src/components/tag-quality/contract-wizard');
    render(<ContractWizard initialKeys={[]} />);
    await waitFor(() => {
      expect(screen.getByDisplayValue('CostCenter')).toBeInTheDocument();
    });
  });

  it('NO duplica cuando la key ya estaba en initialKeys (case-insensitive)', async () => {
    searchParamsMock.set('prefill', 'application_service');
    const { ContractWizard } = await import('../../src/components/tag-quality/contract-wizard');
    render(
      <ContractWizard
        initialKeys={[
          {
            name: 'Application_Service',
            isRequired: true,
            values: [{ name: 'web', isOpenSet: false }],
          },
        ]}
      />,
    );
    await waitFor(() => {
      // Hay exactamente uno con ese name (el de initialKeys, casing original).
      const inputs = screen.getAllByDisplayValue('Application_Service');
      expect(inputs).toHaveLength(1);
      // El prefill con casing distinto NO produjo un segundo input.
      expect(screen.queryByDisplayValue('application_service')).not.toBeInTheDocument();
    });
  });

  it('ignora silenciosamente chars peligrosos (no crash, no toast, no key agregada)', async () => {
    searchParamsMock.set('prefill', "Owner'; DROP TABLE--");
    const { ContractWizard } = await import('../../src/components/tag-quality/contract-wizard');
    render(<ContractWizard initialKeys={[]} />);
    // Damos un tick para que el effect corra. Después de eso, NO debería
    // haber un input con el prefill peligroso ni un crash detectable.
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryByDisplayValue("Owner'; DROP TABLE--")).not.toBeInTheDocument();
    // Tampoco hay un mensaje de error visible al usuario.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sin ?prefill= no agrega keys ni crashea', async () => {
    const { ContractWizard } = await import('../../src/components/tag-quality/contract-wizard');
    render(<ContractWizard initialKeys={[]} />);
    await new Promise((r) => setTimeout(r, 10));
    // Sin prefill y sin initialKeys, no hay inputs de nombre de etiqueta.
    expect(screen.queryByPlaceholderText(/Nombre de la etiqueta/i)).not.toBeInTheDocument();
  });
});
