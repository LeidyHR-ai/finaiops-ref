import type { Contract } from './contract-types';

/**
 * Renders the contract as a human-readable Markdown document.
 * Used for storage in Blob and for sharing with the customer's Azure team.
 */
export function renderContractMd(contract: Contract): string {
  const date = contract.signedAt.toISOString().slice(0, 10);
  const lines: string[] = [];

  lines.push(`# Contrato de Analítica de Tags — Tenant ${contract.tenantId}`);
  lines.push('');
  lines.push(`**Firmado:** ${date} por usuario ${contract.signedBy ?? 'desconocido'}`);
  lines.push(`**Versión:** ${contract.version}`);
  lines.push(`**Estado:** ${contract.status}`);
  if (contract.notes) lines.push(`**Notas:** ${contract.notes}`);
  lines.push('');

  lines.push('## Keys canónicas');
  lines.push('');
  lines.push('| Key | Requerida | Values canónicos |');
  lines.push('| --- | --- | --- |');
  for (const key of contract.keys) {
    const required = key.isRequired ? 'Sí' : 'No';
    const valuesStr = key.values
      .map((v) => (v.isOpenSet ? 'libre' : (v.name ?? '')))
      .filter((s) => s.length > 0)
      .join(', ');
    lines.push(`| ${key.name} | ${required} | ${valuesStr} |`);
  }
  lines.push('');

  if (contract.subOverrides.length > 0) {
    lines.push('## Excepciones por subscripción');
    lines.push('');
    for (const ov of contract.subOverrides) {
      const action = ov.aflojaRequerida ? 'aflojada (no requerida)' : 'sin cambio';
      const notes = ov.notes ? ` — ${ov.notes}` : '';
      lines.push(`- **${ov.subAccountId}**: \`${ov.keyName}\` ${action}${notes}`);
    }
    lines.push('');
  }

  lines.push('---');
  lines.push(
    '*Documento auto-generado por FinAiOps. Editable solo a través de la UI del producto.*',
  );
  lines.push('');

  return lines.join('\n');
}
