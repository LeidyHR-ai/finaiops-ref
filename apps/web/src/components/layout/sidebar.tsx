'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Compass,
  TrendingUp,
  AlertTriangle,
  Tags,
  Users,
  Plus,
  Shield,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type NavItem = {
  href: string;
  label: string;
  icon?: LucideIcon;
  prefix: string;
};

const items: NavItem[] = [
  { href: '/overview', label: 'Resumen', icon: BarChart3, prefix: '/overview' },
  { href: '/explorer', label: 'Explorador', icon: Compass, prefix: '/explorer' },
  { href: '/trends', label: 'Tendencias', icon: TrendingUp, prefix: '/trends' },
  { href: '/anomalies', label: 'Anomalías', icon: AlertTriangle, prefix: '/anomalies' },
  { href: '/tag-quality/overview', label: 'Analítica de Tags', icon: Tags, prefix: '/tag-quality' },
  { href: '/spending', label: 'Gasto por App', icon: Users, prefix: '/spending' },
  { href: '/inventario', label: 'Inventario', prefix: '/inventario' },
];

export function Sidebar({ isAdmin = false }: { isAdmin?: boolean }) {
  const path = usePathname();
  return (
    <aside className="bg-muted/30 w-60 border-r p-4">
      <nav className="space-y-1">
        {items.map((it) => {
          const Icon = it.icon;
          const active = path?.startsWith(it.prefix);
          return (
            <Link
              key={it.href}
              href={it.href}
              className={cn(
                'hover:bg-accent flex items-center gap-2 rounded-md px-3 py-2 text-sm',
                active && 'bg-accent font-medium',
              )}
            >
              {Icon ? (
                <Icon className="h-4 w-4" />
              ) : (
                <span className="inline-block h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{it.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-6 border-t pt-4">
        <h3 className="text-muted-foreground mb-2 px-3 text-xs font-medium">Mis tableros</h3>
        <Link
          href="/dashboards/new"
          className="hover:bg-accent flex items-center gap-2 rounded-md px-3 py-2 text-sm"
        >
          <Plus className="h-4 w-4" />
          Nuevo
        </Link>
      </div>
      {isAdmin && (
        <div className="mt-6 border-t pt-4">
          <h3 className="text-muted-foreground mb-2 px-3 text-xs font-medium">Admin</h3>
          <Link
            href="/admin/users"
            className={cn(
              'hover:bg-accent flex items-center gap-2 rounded-md px-3 py-2 text-sm',
              path?.startsWith('/admin/users') && 'bg-accent font-medium',
            )}
          >
            <Shield className="h-4 w-4" />
            Usuarios
          </Link>
        </div>
      )}
    </aside>
  );
}
