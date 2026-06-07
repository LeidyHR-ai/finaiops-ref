# Tag Analytics — Sprint 5 design (jerarquía, tabs, headers)

Branch: `feat/tag-quality-sprint-5-hierarchy-tabs-headers`

Cierra 5 hallazgos del audit Impeccable: **M1, M2, M10, M21, M39**. Toca `tag-quality/layout.tsx` y las 5 sub-pages. No toca SubFilterBar ni el filtro global.

---

## Resumen ejecutivo

- **M1** — Dos H1 above-the-fold (`"Analítica de Tags"` del layout + H1 por página). El del layout baja a eyebrow/breadcrumb. El de las páginas se queda como H1 Headline 24/600.
- **M2** — Tabs activa indistinguible. Se extrae la nav a un componente client (`tag-quality-tabs-nav.tsx`) con `usePathname` para marcar la activa con `border-b-2 border-primary` + `text-foreground font-medium`; inactivas `text-muted-foreground hover:text-foreground`. **Layout sigue server component** (no migrar todo a client).
- **M10** — `/contract/edit` y `/contract/sub-overrides` ganan header H1 + descriptor consistentes con el resto.
- **M21** — Status indicator de contrato (`ContractStatusBadge`) al lado del eyebrow del layout: `"Contrato v3 anclado"` (neutral) o `"Sin contrato — firme"` (link al wizard). Si hay warnings, dot ámbar `size-1.5 bg-amber-500` (excepción documentada al tabú anti-color del audit; ya se usa en `ContractWarningBanner`). El layout consulta `getActiveContract` y `getTagQualityMetrics` para saber `version` y si hay `warnings.length > 0`.
- **M39** — **Mantener custom nav** (NO migrar al primitive `<Tabs>` de base-ui). Razón: el primitive de `apps/web/src/components/ui/tabs.tsx` es controlled tabs con `<TabsPanel>`, no nav routed. Forzarlo requeriría hoistear el routing al cliente o duplicar paneles vacíos. Mejor opción de bajo riesgo: nav `<Link>` + active state correcto + ARIA (`role="tablist"` NO — son links de navegación; usar `aria-current="page"` y focus-visible ring estándar).

---

## Mapeo por archivo

### 1. `apps/web/src/app/(dashboard)/tag-quality/layout.tsx` (server)

**Antes:**

```tsx
<h1 className="text-2xl font-semibold">Analítica de Tags</h1>
<div className="flex items-end justify-between gap-4 border-b">
  <nav className="flex gap-1">
    {tabs.map(t => <Link className="hover:bg-accent rounded-t-md px-4 py-2 text-sm" .../>)}
  </nav>
  <div className="pb-2"><SubFilterBar .../></div>
</div>
```

**Después:**

```tsx
const [rawSubs, contract, metrics] = await Promise.all([
  listSubAccounts(),
  getActiveContract(tenantId), // necesita session/tenant
  getTagQualityMetrics(tenantId), // para warnings count
]);
const hasWarnings = (metrics?.warnings.length ?? 0) > 0;

<div className="space-y-6">
  <div className="flex items-baseline justify-between gap-3">
    <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
      Analítica de Tags
    </p>
    <ContractStatusBadge version={contract?.version ?? null} hasWarnings={hasWarnings} />
  </div>
  <div className="flex items-end justify-between gap-4 border-b">
    <TagQualityTabsNav hasWarnings={hasWarnings} />
    <div className="pb-2">
      <SubFilterBar subs={subs} />
    </div>
  </div>
  {children}
</div>;
```

Notas:

- El layout necesita `auth()` + `getSessionTenantId(session)` para `getActiveContract` y `getTagQualityMetrics`. Aún server-side — Auth.js v5 corre en server.
- Eyebrow `text-xs uppercase tracking-wide font-medium text-muted-foreground` — matchea Label en DESIGN.md.
- `getTagQualityMetrics` sin `subAccountId` filter (vista global de warnings — el filtro de sub afecta solo a la página, no a la badge del header). Acepta esto como costo de la coherencia del header.

### 2. `apps/web/src/components/tag-quality/tag-quality-tabs-nav.tsx` (NUEVO, client)

```tsx
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const tabs = [
  { href: '/tag-quality/overview', label: 'Resumen' },
  { href: '/tag-quality/coverage', label: 'Cobertura' },
  { href: '/tag-quality/contract', label: 'Contrato' },
];

export function TagQualityTabsNav({ hasWarnings }: { hasWarnings: boolean }) {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1" aria-label="Secciones de Analítica de Tags">
      {tabs.map((t) => {
        const isActive = pathname === t.href || pathname.startsWith(t.href + '/');
        const showDot = hasWarnings && t.href === '/tag-quality/contract';
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'relative inline-flex items-center gap-1.5 px-4 py-2 text-sm transition-colors',
              'focus-visible:ring-ring/50 rounded-t-md focus-visible:ring-3 focus-visible:outline-none',
              'border-b-2',
              isActive
                ? 'border-primary text-foreground font-medium'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent border-transparent',
            )}
          >
            {t.label}
            {showDot && (
              <span aria-label="hay alertas" className="size-1.5 rounded-full bg-amber-500" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
```

Notas:

- `pathname.startsWith(t.href + '/')` cubre sub-rutas (`/contract/edit`, `/contract/sub-overrides` activan la tab Contrato).
- `border-b-2` siempre presente (transparente en inactivas) para evitar layout shift de 2px al cambiar.
- `aria-current="page"` para AT en vez de `role="tab"` (estos son nav links routed).
- Focus ring custom matching DESIGN.md (`ring-3 ring-ring/50`).
- `bg-amber-500` es excepción documentada (alineada con `ContractWarningBanner` existente que usa amber); registrada en notas del PR.

### 3. `apps/web/src/components/tag-quality/contract-status-badge.tsx` (NUEVO, server-safe)

```tsx
import Link from 'next/link';
import { cn } from '@/lib/utils';

interface Props {
  version: number | null;
  hasWarnings: boolean;
}

export function ContractStatusBadge({ version, hasWarnings }: Props) {
  if (version === null) {
    return (
      <Link
        href="/tag-quality/contract/edit"
        className={cn(
          'text-xs font-medium',
          'text-muted-foreground hover:text-foreground transition-colors',
          'focus-visible:ring-ring/50 rounded-md focus-visible:ring-3 focus-visible:outline-none',
        )}
      >
        Sin contrato — firme
      </Link>
    );
  }
  return (
    <p className="text-muted-foreground inline-flex items-center gap-1.5 text-xs font-medium">
      <span>Contrato v{version} anclado</span>
      {hasWarnings && (
        <span aria-label="con alertas" className="size-1.5 rounded-full bg-amber-500" />
      )}
    </p>
  );
}
```

- Sin estado activo (versión anclada) → muted-foreground neutro, no primary. Evita gritarle al usuario.
- "Sin contrato" es link al wizard (acción primaria de onboarding). Sigue siendo discreto — text-xs muted hover-foreground — no botón teal.

### 4. `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`

Sin cambios estructurales. La H1 existente (`<h1 className="text-2xl font-semibold tracking-tight">Resumen</h1>` línea 89) queda. Ya está alineada con DESIGN.md Headline.

### 5. `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`

Sin cambios estructurales (H1 línea 70 ya OK).

### 6. `apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx`

Sin cambios estructurales (H1 líneas 56 y 98 ya OK). El badge `Anclado vN desde fecha` del header de página se queda — es información más rica (incluye fecha de firma) que el del layout. Es **redundancia intencional**: el layout-status sirve cuando el usuario está en Resumen o Cobertura; el header de página sirve cuando está en Contrato y necesita la fecha. Documentar en commit message.

### 7. `apps/web/src/app/(dashboard)/tag-quality/contract/edit/page.tsx`

**Antes:**

```tsx
<div className="space-y-6">
  <h2 className="text-base font-medium">
    {existing ? 'Reabrir contrato' : 'Firmar contrato inicial'}
  </h2>
  <p className="text-muted-foreground text-sm">...</p>
  <ContractWizard initialKeys={existing?.keys} />
</div>
```

**Después:**

```tsx
<div className="space-y-6">
  <header className="space-y-2">
    <h1 className="text-2xl font-semibold tracking-tight">
      {existing ? 'Reabrir contrato' : 'Firmar contrato inicial'}
    </h1>
    <p className="text-muted-foreground text-sm">
      Defina qué keys son canónicas, sus valores aprobados y si son requeridas. Al firmar, se genera
      una nueva versión del contrato.
    </p>
  </header>
  <ContractWizard initialKeys={existing?.keys} />
</div>
```

(h2 → h1 + envuelto en `<header>` con descriptor; texto del descriptor ya existe, se mueve adentro del header).

### 8. `apps/web/src/app/(dashboard)/tag-quality/contract/sub-overrides/page.tsx`

**Antes:**

```tsx
return (
  <div className="space-y-6">
    <Card className="p-4">
      <h3 className="mb-2 text-sm font-medium">Crear excepción por suscripción</h3>
      <p className="text-muted-foreground mb-3 text-xs">Solo se permiten excepciones...</p>
      <SubOverrideForm ... />
    </Card>
    {contract.subOverrides.length > 0 && (
      <Card className="p-4"><h4 className="mb-3 text-sm font-medium">Excepciones activas</h4>...</Card>
    )}
  </div>
);
```

**Después:**

```tsx
return (
  <div className="space-y-6">
    <header className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Excepciones por suscripción</h1>
      <p className="text-muted-foreground text-sm">
        Cada suscripción puede declarar exceptuada una key del contrato global cuando aplica.
        No puede inventar keys distintas — solo eximir.
      </p>
    </header>
    <Card className="px-4 py-4">
      <h2 className="text-sm font-medium">Crear excepción</h2>
      <p className="text-muted-foreground mb-3 text-xs">
        Solo se permiten excepciones sobre keys del contrato global.
      </p>
      <SubOverrideForm contract={contract} subs={subs} />
    </Card>
    {contract.subOverrides.length > 0 && (
      <Card className="px-4 py-4">
        <h2 className="text-sm font-medium">Excepciones activas</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {contract.subOverrides.map(...)}
        </ul>
      </Card>
    )}
  </div>
);
```

Cambios:

- Page header H1 + descriptor agregado.
- `<h3>` y `<h4>` dentro de Cards → `<h2>` (jerarquía: H1 página, H2 secciones dentro de la página). Card primitive ya trae `py-4`; usar `px-4 py-4` solo si quieres reforzar (la primitive ya lo tiene → quitar el `py-4` si funciona sin él; **decisión: dejar `p-4` actual sin redeclarar — Card ya hornea `py-4`, solo agrego `px-4`**).
- Descriptor del Card "Crear excepción" se acorta porque el descriptor del page header ya carga la explicación contextual.

---

## Validación

1. `pnpm --filter web typecheck` — confirmar Auth.js + nuevos imports.
2. `pnpm --filter web lint` — Tailwind sort + no unused.
3. `pnpm --filter web test` — copy-no-voseo y copy-no-anglicismos siguen verdes (no introducir voseo en strings nuevos; "firme" es imperativo formal, no voseo).
4. `pnpm --filter web build` (timeout 600s) — confirmar RSC boundary (layout sigue server, nav nuevo es client).
5. Visual smoke: navegar a `/tag-quality/overview` → ver eyebrow, una sola H1, tab Resumen activa con border-b primary. Navegar a `/tag-quality/contract/edit` → tab Contrato activa (sub-ruta). Si hay warnings y contrato sin keys de la sub, ver dot ámbar.

---

## Anti-goals

- NO migrar al primitive `<Tabs>` de base-ui (M39 decidido: custom nav con accesibilidad correcta).
- NO tocar `SubFilterBar` ni el filtro global.
- NO cambiar `HeroStrip`, `ContractWarningBanner`, ni el cuerpo de las pages.
- NO introducir nuevos tokens de color (amber-500 es excepción ya usada en ContractWarningBanner — no se expande a más superficies en este sprint).

---

## Riesgos / notas

- **Costo de query extra en layout**: `getActiveContract` + `getTagQualityMetrics` corren en cada renderer del layout (tres tabs). `getTagQualityMetrics` sin filtro de sub es la query más cara. Mitigación: ya hay Next 16 cache implícito por request; si hace ruido en prod, se pasa a una versión liviana `getContractWarningsSummary` en un sprint follow-up. Documentar en notes.
- **Auth en layout**: el layout actual NO llama `auth()`. Agregarlo no es regresión funcional pero sí cambia la frontera de error — si la sesión expira, el layout puede romper el render de toda la sub-app. Mitigación: en lugar de redirect, hacer fallback graceful — si no hay session, dejar `version=null` y `hasWarnings=false`. Los page components ya hacen su propio redirect.
- **`pathname.startsWith(t.href + '/')`**: cubre `/tag-quality/contract/edit` y `/tag-quality/contract/sub-overrides` activando tab Contrato. No hay sub-rutas en `/overview` ni `/coverage` actualmente, pero el patrón está listo.
