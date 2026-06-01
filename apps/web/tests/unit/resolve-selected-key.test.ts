import { describe, expect, it } from 'vitest';
import { resolveSelectedKey } from '@/lib/tag-quality/resolve-selected-key';

describe('resolveSelectedKey', () => {
  it('sin urlKey + con contrato → null (mostrar agregado)', () => {
    expect(
      resolveSelectedKey({ urlKey: null, hasContract: true, defaultExplorerKey: 'Owner' }),
    ).toBeNull();
  });

  it('sin urlKey + sin contrato → defaultExplorerKey', () => {
    expect(
      resolveSelectedKey({ urlKey: null, hasContract: false, defaultExplorerKey: 'env' }),
    ).toBe('env');
  });

  it('sin urlKey + sin contrato + sin defaultExplorerKey → null', () => {
    expect(
      resolveSelectedKey({ urlKey: null, hasContract: false, defaultExplorerKey: null }),
    ).toBeNull();
  });

  it('con urlKey → urlKey (independiente de contrato)', () => {
    expect(
      resolveSelectedKey({ urlKey: 'Environment', hasContract: true, defaultExplorerKey: 'Owner' }),
    ).toBe('Environment');
    expect(
      resolveSelectedKey({ urlKey: 'env', hasContract: false, defaultExplorerKey: 'cost-center' }),
    ).toBe('env');
  });

  it('urlKey vacío string → tratado como sin selección (caso reset desde dropdown)', () => {
    expect(
      resolveSelectedKey({ urlKey: '', hasContract: true, defaultExplorerKey: 'Owner' }),
    ).toBeNull();
  });
});
