// apps/web/tests/unit/copy-no-anglicismos.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Sprint 4 (audit 2026-06-06): guard contra anglicismos en copy user-facing
 * de Tag Analytics. Espejo del copy-no-voseo.test.ts pero contra mezclas
 * EN/ES no-canonical (key/value sueltos, drill-down, quick wins, etc).
 *
 * Términos PRESERVADOS (whitelist) — son FOCUS/Azure canonical o brand:
 *   BilledCost, EffectiveCost, Tags_json, Resource Group, Application_Service,
 *   Environment, tag_key, tag_value, untagged, Subscription, tag canónico,
 *   "Tags" (concepto brand — feature name "Analítica de Tags"), "Tags
 *   detectados" (h4 wizard), tenant, workspace de Fabric.
 *
 * Por eso los patrones NO matchean "key" en general (eso pegaría a
 * `tag_key`, `keyName`, `key={i}`, etc). Matchean compounds y frases
 * específicas de copy mezclada EN/ES.
 */
const ANGLICISM_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  // Compound labels Frankenstein
  { pattern: /(?<!\w)Tag clave(?!\w)/gi, label: '"Tag clave" → "Etiqueta"' },
  { pattern: /(?<!\w)Cobertura-key(?!\w)/gi, label: '"Cobertura-key" → "Cobertura por etiqueta"' },
  // English idioms no whitelisted
  { pattern: /(?<!\w)drill-down(?!\w)/gi, label: '"drill-down" → "detalle"' },
  { pattern: /(?<!\w)Quick wins(?!\w)/gi, label: '"Quick wins" → "Categorías para mejorar"' },
  { pattern: /(?<!\w)tag policy(?!\w)/gi, label: '"tag policy" → "política de etiquetas"' },
  // "tag keys" plural compound — la canonical "tag_key" (con underscore) sigue OK
  { pattern: /(?<!\w)tag keys(?!\w)/gi, label: '"tag keys" → "etiquetas"' },
  // "key/keys" en patrones artículo+sustantivo (copy ES, no identificadores TS)
  { pattern: /(?<!\w)la key(?!\w)/g, label: '"la key" → "la etiqueta"' },
  { pattern: /(?<!\w)una key(?!\w)/g, label: '"una key" → "una etiqueta"' },
  { pattern: /(?<!\w)esa key(?!\w)/g, label: '"esa key" → "esa etiqueta"' },
  { pattern: /(?<!\w)esta key(?!\w)/g, label: '"esta key" → "esta etiqueta"' },
  { pattern: /(?<!\w)cada key(?!\w)/g, label: '"cada key" → "cada etiqueta"' },
  { pattern: /(?<!\w)las keys(?!\w)/g, label: '"las keys" → "las etiquetas"' },
  {
    pattern: /(?<!\w)keys requeridas(?!\w)/gi,
    label: '"keys requeridas" → "etiquetas requeridas"',
  },
  { pattern: /(?<!\w)keys canónicas(?!\w)/gi, label: '"keys canónicas" → "etiquetas canónicas"' },
  { pattern: /(?<!\w)Keys canónicas(?!\w)/g, label: '"Keys canónicas" → "Etiquetas canónicas"' },
  // "value/values" en contextos copy ES (no identifiers TS como `valueAt`)
  { pattern: /(?<!\w)value canónico(?!\w)/gi, label: '"value canónico" → "valor canónico"' },
  {
    pattern: /(?<!\w)values declarados(?!\w)/gi,
    label: '"values declarados" → "valores declarados"',
  },
  { pattern: /(?<!\w)values libres(?!\w)/gi, label: '"values libres" → "valores libres"' },
  { pattern: /(?<!\w)value no vacío(?!\w)/gi, label: '"value no vacío" → "valor no vacío"' },
  { pattern: /(?<!\w)Values aceptados(?!\w)/g, label: '"Values aceptados" → "Valores aceptados"' },
];

const UI_DIRS = ['apps/web/src/app/(dashboard)/tag-quality', 'apps/web/src/components/tag-quality'];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(tsx|ts)$/.test(entry)) out.push(full);
  }
  return out;
}

describe('copy: no anglicismos mezcla EN/ES en UI de Analítica de Tags', () => {
  const root = join(__dirname, '..', '..', '..', '..'); // repo root
  const files = UI_DIRS.flatMap((rel) => walk(join(root, rel)));

  it('los directorios UI contienen archivos a escanear', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    it(`no contiene anglicismos: ${file.replace(root + '/', '')}`, () => {
      const content = readFileSync(file, 'utf-8');
      const hits: string[] = [];
      for (const { pattern, label } of ANGLICISM_PATTERNS) {
        const matches = content.match(pattern);
        if (matches) hits.push(`${label} (${matches.length}x)`);
      }
      expect(hits, `Anglicismos encontrados en ${file}:\n  ${hits.join('\n  ')}`).toEqual([]);
    });
  }
});
