import { describe, it, expect } from 'vitest';
import {
  tagContracts,
  tagContractKeys,
  tagContractValues,
  tagContractSubOverrides,
  tagValidationRules,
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

describe('tagContractSubOverrides schema', () => {
  it('exposes id, contractId, subAccountId, keyName, aflojaRequerida', () => {
    const cols = Object.keys(tagContractSubOverrides);
    expect(cols).toEqual(
      expect.arrayContaining(['id', 'contractId', 'subAccountId', 'keyName', 'aflojaRequerida']),
    );
  });
});

describe('tagValidationRules refactor', () => {
  it('uses tenantId (not ownerId)', () => {
    const cols = Object.keys(tagValidationRules);
    expect(cols).toEqual(
      expect.arrayContaining([
        'id',
        'tenantId',
        'tagKey',
        'isRequired',
        'allowedValues',
        'namingRegex',
        'weightInScore',
      ]),
    );
    expect(cols).not.toContain('ownerId');
  });
});
