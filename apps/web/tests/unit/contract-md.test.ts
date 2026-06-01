import { describe, it, expect } from 'vitest';
import { renderContractMd } from '@/lib/tag-quality/contract-md';
import type { Contract } from '@/lib/tag-quality/contract-types';

const fixtureContract: Contract = {
  id: 'contract-uuid-1',
  tenantId: 'TI724',
  version: 1,
  signedAt: new Date('2026-05-30T10:00:00Z'),
  signedBy: 'user-uuid-1',
  status: 'active',
  keys: [
    {
      name: 'Application_Service',
      isRequired: true,
      values: [{ name: null, isOpenSet: true }],
    },
    {
      name: 'Environment',
      isRequired: true,
      values: [
        { name: 'prod', isOpenSet: false },
        { name: 'dev', isOpenSet: false },
        { name: 'qa', isOpenSet: false },
      ],
    },
  ],
  subOverrides: [
    {
      subAccountId: 'TI724-PRUEBAS',
      keyName: 'Environment',
      aflojaRequerida: true,
      notes: 'sandbox sin reglas estrictas',
    },
  ],
};

describe('renderContractMd', () => {
  it('renders header with version, tenantId, and signedAt', () => {
    const md = renderContractMd(fixtureContract);
    expect(md).toContain('# Contrato de Analítica de Tags — Tenant TI724');
    expect(md).toContain('Versión:** 1');
    expect(md).toContain('2026-05-30');
  });

  it('renders keys table with required marks', () => {
    const md = renderContractMd(fixtureContract);
    expect(md).toMatch(/\|\s*Application_Service\s*\|\s*Sí\s*\|/);
    expect(md).toMatch(/\|\s*Environment\s*\|\s*Sí\s*\|/);
  });

  it('renders values per key, with "libre" when isOpenSet', () => {
    const md = renderContractMd(fixtureContract);
    expect(md).toContain('libre');
    expect(md).toContain('prod, dev, qa');
  });

  it('renders sub overrides section', () => {
    const md = renderContractMd(fixtureContract);
    expect(md).toContain('## Excepciones por subscripción');
    expect(md).toContain('TI724-PRUEBAS');
    expect(md).toContain('sandbox sin reglas estrictas');
  });

  it('omits sub overrides section when none', () => {
    const md = renderContractMd({ ...fixtureContract, subOverrides: [] });
    expect(md).not.toContain('## Excepciones por subscripción');
  });
});
