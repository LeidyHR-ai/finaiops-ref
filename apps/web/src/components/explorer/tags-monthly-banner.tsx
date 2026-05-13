export function TagsMonthlyBanner() {
  return (
    <div className="rounded-md border border-yellow-400 bg-yellow-50 px-3 py-2 text-xs text-yellow-900 dark:bg-yellow-950 dark:text-yellow-100">
      Las tags sólo se pueden consultar a nivel <strong>mensual</strong>. Cambia la granularidad a{' '}
      <strong>Mes</strong> para verlas, o elige otra dimensión.
    </div>
  );
}
