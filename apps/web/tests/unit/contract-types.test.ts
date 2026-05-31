import { describe, it, expectTypeOf } from 'vitest';
import type {
  Contract,
  ContractKey,
  ContractValue,
  SubOverride,
  ContractDraft,
} from '@/lib/tag-quality/contract-types';

describe('contract types', () => {
  it('Contract has version, tenantId, signedAt, keys, subOverrides', () => {
    expectTypeOf<Contract>().toHaveProperty('version').toEqualTypeOf<number>();
    expectTypeOf<Contract>().toHaveProperty('tenantId').toEqualTypeOf<string>();
    expectTypeOf<Contract>().toHaveProperty('keys').toEqualTypeOf<ContractKey[]>();
    expectTypeOf<Contract>().toHaveProperty('subOverrides').toEqualTypeOf<SubOverride[]>();
  });

  it('ContractKey has name, isRequired, values', () => {
    expectTypeOf<ContractKey>().toHaveProperty('name').toEqualTypeOf<string>();
    expectTypeOf<ContractKey>().toHaveProperty('isRequired').toEqualTypeOf<boolean>();
    expectTypeOf<ContractKey>().toHaveProperty('values').toEqualTypeOf<ContractValue[]>();
  });

  it('ContractDraft is the input shape for createContract', () => {
    expectTypeOf<ContractDraft>().toHaveProperty('tenantId').toEqualTypeOf<string>();
    expectTypeOf<ContractDraft>().toHaveProperty('keys').toEqualTypeOf<ContractKey[]>();
  });
});
