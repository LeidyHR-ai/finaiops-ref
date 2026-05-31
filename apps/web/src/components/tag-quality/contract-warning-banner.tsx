import Link from 'next/link';

interface Props {
  warnings: Array<{ key: string; reason: 'no-values' }>;
}

export function ContractWarningBanner({ warnings }: Props) {
  if (warnings.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-700 dark:bg-amber-950/30">
      <div className="font-medium text-amber-900 dark:text-amber-100">Atención al contrato</div>
      <ul className="mt-2 space-y-1 text-amber-900 dark:text-amber-100">
        {warnings.map((w) => (
          <li key={w.key}>
            La key <code className="font-mono">{w.key}</code> no tiene values declarados — reabrí el
            contrato para definirlos.
          </li>
        ))}
      </ul>
      <Link
        href="/tag-quality/contract/edit"
        className="text-primary mt-3 inline-block text-xs underline-offset-4 hover:underline"
      >
        Reabrir contrato →
      </Link>
    </div>
  );
}
