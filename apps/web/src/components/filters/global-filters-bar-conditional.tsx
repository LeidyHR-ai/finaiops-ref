'use client';

import { usePathname } from 'next/navigation';
import { GlobalFiltersBar } from './global-filters-bar';

// Páginas que ya montaron PageControlBar y NO deben mostrar el filtro global
// del topbar (evita duplicación de date + subs). Cuando todas las páginas
// migren, este wrapper se elimina junto con el GlobalFiltersBar del topbar.
const SUPPRESS_IN_PATHS = ['/explorer'];

export function GlobalFiltersBarConditional() {
  const pathname = usePathname();
  if (pathname && SUPPRESS_IN_PATHS.some((p) => pathname.startsWith(p))) return null;
  return <GlobalFiltersBar />;
}
