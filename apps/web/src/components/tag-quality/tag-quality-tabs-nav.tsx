'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const tabs = [
  { href: '/tag-quality/overview', label: 'Resumen' },
  { href: '/tag-quality/coverage', label: 'Cobertura' },
  { href: '/tag-quality/contract', label: 'Contrato' },
] as const;

interface Props {
  /**
   * Cuando hay warnings activos en el contrato, mostramos un dot ámbar
   * en la tab "Contrato" (la única que lleva al detalle del contrato).
   * El color amber-500 es la misma excepción ya documentada en
   * `ContractWarningBanner` — no se expande a más superficies.
   */
  hasWarnings: boolean;
}

export function TagQualityTabsNav({ hasWarnings }: Props) {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1" aria-label="Secciones de Analítica de Tags">
      {tabs.map((t) => {
        // Activa la tab cuando el pathname coincide exacto O cuando es
        // una sub-ruta de la tab (ej. /tag-quality/contract/edit activa Contrato).
        const isActive = pathname === t.href || pathname.startsWith(t.href + '/');
        const showDot = hasWarnings && t.href === '/tag-quality/contract';
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'relative inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-4 py-2 text-sm transition-colors',
              'focus-visible:ring-ring/50 focus-visible:ring-3 focus-visible:outline-none',
              isActive
                ? 'border-primary text-foreground font-medium'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground border-transparent',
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
