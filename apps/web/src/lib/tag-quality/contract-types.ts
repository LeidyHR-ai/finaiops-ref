/**
 * Domain types for the Tag Quality contract.
 * The Postgres schema in lib/postgres/schema/tag-quality.ts is the source of
 * truth for storage; these types represent the hydrated domain object used
 * by services and UI.
 */

export interface ContractValue {
  name: string | null;
  isOpenSet: boolean;
}

export interface ContractKey {
  name: string;
  isRequired: boolean;
  values: ContractValue[];
}

export interface SubOverride {
  subAccountId: string;
  keyName: string;
  aflojaRequerida: boolean;
  notes?: string;
}

export interface Contract {
  id: string;
  tenantId: string;
  version: number;
  signedAt: Date;
  signedBy: string | null;
  status: 'draft' | 'active' | 'superseded';
  notes?: string;
  keys: ContractKey[];
  subOverrides: SubOverride[];
}

export interface ContractDraft {
  tenantId: string;
  keys: ContractKey[];
  subOverrides?: SubOverride[];
  notes?: string;
}
