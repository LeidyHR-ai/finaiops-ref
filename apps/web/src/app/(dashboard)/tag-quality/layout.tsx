import Link from 'next/link';

const tabs = [
  { href: '/tag-quality/overview', label: 'Resumen' },
  { href: '/tag-quality/coverage', label: 'Cobertura' },
  { href: '/tag-quality/consistency', label: 'Consistencia' },
  { href: '/tag-quality/alignment', label: 'Alineación' },
  { href: '/tag-quality/trends', label: 'Tendencias' },
  { href: '/tag-quality/plan-ai', label: 'Plan IA' },
  { href: '/tag-quality/contract', label: 'Contrato' },
];

export default function TagQualityLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Calidad de tags</h1>
      <nav className="flex gap-1 border-b">
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className="hover:bg-accent rounded-t-md px-4 py-2 text-sm"
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
