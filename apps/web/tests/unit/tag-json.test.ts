import { describe, it, expect } from 'vitest';
import {
  jsonPathForKey,
  jsonValueExpr,
  isKeyPresentNonEmptyExpr,
} from '../../src/lib/fabric/queries/tag-json';

describe('tag-json helpers', () => {
  it('jsonPathForKey returns quoted $.<key> for safe key', () => {
    expect(jsonPathForKey('Application_Service')).toBe("'$.Application_Service'");
  });

  it('jsonPathForKey rejects key with invalid characters', () => {
    expect(() => jsonPathForKey('weird; DROP TABLE')).toThrow(/caracteres no soportados/i);
  });

  it('jsonValueExpr builds JSON_VALUE expression against Tags_json', () => {
    expect(jsonValueExpr('Environment')).toBe("JSON_VALUE(s.Tags_json, '$.Environment')");
  });

  it('isKeyPresentNonEmptyExpr returns SQL that excludes NULL and empty string', () => {
    const sql = isKeyPresentNonEmptyExpr('Environment');
    expect(sql).toContain("JSON_VALUE(s.Tags_json, '$.Environment') IS NOT NULL");
    expect(sql).toContain("JSON_VALUE(s.Tags_json, '$.Environment') <> ''");
  });
});
