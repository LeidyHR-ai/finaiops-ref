import Link from 'next/link';
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';
import { SubFilterBar } from '@/components/tag-quality/sub-filter-bar';

const tabs = [
  { href: '/tag-quality/overview', label: 'Resumen' },
  { href: '/tag-quality/coverage', label: 'Cobertura' },
  { href: '/tag-quality/consistency', label: 'Consistencia' },
  { href: '/tag-quality/alignment', label: 'Alineación' },
  { href: '/tag-quality/trends', label: 'Tendencias' },
  { href: '/tag-quality/plan-ai', label: 'Plan IA' },
  { href: '/tag-quality/contract', label: 'Contrato' },
];

export default async function TagQualityLayout({ children }: { children: React.ReactNode }) {
  const rawSubs = await listSubAccounts();
  const subs = rawSubs.map((r) => ({
    subAccountId: r.sub_account_id,
    subAccountName: r.sub_account_name,
  }));
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Calidad de tags</h1>
      <div className="flex items-end justify-between gap-4 border-b">
        <nav className="flex gap-1">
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
        <div className="pb-2">
          <SubFilterBar subs={subs} />
        </div>
      </div>
      {children}
    </div>
  );
}
