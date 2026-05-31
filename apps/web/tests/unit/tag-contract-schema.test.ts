import { describe, it, expect } from 'vitest';
import {
  tagContracts,
  tagContractKeys,
  tagContractValues,
} from '@/lib/postgres/schema/tag-quality';

describe('tagContracts schema', () => {
  it('exposes id, tenantId, version, signedAt, signedBy, status', () => {
    const cols = Object.keys(tagContracts);
    expect(cols).toEqual(
      expect.arrayContaining(['id', 'tenantId', 'version', 'signedAt', 'signedBy', 'status']),
    );
  });
});

describe('tagContractKeys schema', () => {
  it('exposes id, contractId, keyName, isRequired', () => {
    const cols = Object.keys(tagContractKeys);
    expect(cols).toEqual(expect.arrayContaining(['id', 'contractId', 'keyName', 'isRequired']));
  });
});

describe('tagContractValues schema', () => {
  it('exposes id, contractKeyId, valueName, isOpenSet', () => {
    const cols = Object.keys(tagContractValues);
    expect(cols).toEqual(expect.arrayContaining(['id', 'contractKeyId', 'valueName', 'isOpenSet']));
  });
});
