// apps/web/tests/unit/copy-no-voseo.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Lista de formas de voseo que NO deben aparecer en archivos UI de tag-quality.
// Brief: docs/superpowers/plans/2026-06-02-tag-quality-plan-2-7-3-copy-corporate-brief.md
const VOSEO_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /(?<!\w)Explorá(?!\w)/g, label: 'Explorá → Explore' },
  { pattern: /(?<!\w)Elegí(?!\w)/g, label: 'Elegí → Seleccione/Elija' },
  { pattern: /(?<!\w)Firmá(?!\w)/g, label: 'Firmá → Firme' },
  { pattern: /(?<!\w)Marcá(?!\w)/g, label: 'Marcá → Marque' },
  { pattern: /(?<!\w)Reabrí(?!\w)/gi, label: 'Reabrí → Reabra' },
  { pattern: /(?<!\w)Empezá(?!\w)/g, label: 'Empezá → Empiece' },
  { pattern: /(?<!\w)Ajustá(?!\w)/gi, label: 'Ajustá → Ajuste' },
  { pattern: /(?<!\w)Iniciá(?!\w)/g, label: 'Iniciá → Inicie' },
  { pattern: /(?<!\w)Andá(?!\w)/g, label: 'Andá → Vaya / Ir a' },
  { pattern: /(?<!\w)Hacé(?!\w)/g, label: 'Hacé → Haga' },
  { pattern: /(?<!\w)Decime(?!\w)/gi, label: 'Decime → Indique' },
  { pattern: /(?<!\w)querés(?!\w)/g, label: 'querés → requiere/necesita' },
  { pattern: /(?<!\w)podés(?!\w)/g, label: 'podés → puede' },
  { pattern: /(?<!\w)tenés(?!\w)/g, label: 'tenés → tiene' },
  { pattern: /(?<!\w)necesitás(?!\w)/g, label: 'necesitás → necesita' },
  { pattern: /(?<!\w)Seleccioná(?!\w)/g, label: 'Seleccioná → Seleccione' },
  { pattern: /(?<!\w)Definí(?!\w)/g, label: 'Definí → Defina' },
  { pattern: /(?<!\w)Redefiní(?!\w)/g, label: 'Redefiní → Redefina' },
  { pattern: /(?<!\w)Aflojá(?!\w)/g, label: 'Aflojá → use "Crear excepción"' },
  // Posesivos informales tu/tus: solo cuando preceden términos del producto que
  // se pueden impersonalizar.
  { pattern: /(?<!\w)tu contrato(?!\w)/gi, label: '"tu contrato" → "el contrato"' },
  { pattern: /(?<!\w)tu tenant(?!\w)/gi, label: '"tu tenant" → "el tenant"' },
  { pattern: /(?<!\w)tu Fabric(?!\w)/g, label: '"tu Fabric" → "el workspace de Fabric"' },
  { pattern: /(?<!\w)tus datos(?!\w)/gi, label: '"tus datos" → "los datos del tenant"' },
];

// Solo archivos UI de tag-quality (page.tsx, componentes client/server).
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

describe('copy: no voseo argentino en UI de Analítica de Tags', () => {
  const root = join(__dirname, '..', '..', '..', '..'); // repo root
  const files = UI_DIRS.flatMap((rel) => walk(join(root, rel)));

  it('los directorios UI contienen archivos a escanear', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    it(`no contiene voseo: ${file.replace(root + '/', '')}`, () => {
      const content = readFileSync(file, 'utf-8');
      const hits: string[] = [];
      for (const { pattern, label } of VOSEO_PATTERNS) {
        const matches = content.match(pattern);
        if (matches) hits.push(`${label} (${matches.length}x)`);
      }
      expect(hits, `Voseo encontrado en ${file}:\n  ${hits.join('\n  ')}`).toEqual([]);
    });
  }
});
