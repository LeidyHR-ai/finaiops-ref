import Link from 'next/link';
import { cn } from '@/lib/utils';

interface Props {
  /** Versión del contrato activo, o null si no hay contrato firmado. */
  version: number | null;
  /** Cuando hay warnings activos, anexa dot ámbar al lado del texto. */
  hasWarnings: boolean;
}

/**
 * Indicador discreto del estado del contrato vigente, mostrado en el header
 * del layout de Analítica de Tags. Sin estado activo (versión anclada) usa
 * `text-muted-foreground` neutro — evita gritarle al usuario cuando el
 * sistema está sano. Si no hay contrato firmado, el indicador se convierte
 * en link discreto al wizard de firma.
 */
export function ContractStatusBadge({ version, hasWarnings }: Props) {
  if (version === null) {
    return (
      <Link
        href="/tag-quality/contract/edit"
        className={cn(
          'text-muted-foreground hover:text-foreground rounded-md text-xs font-medium transition-colors',
          'focus-visible:ring-ring/50 focus-visible:ring-3 focus-visible:outline-none',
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
