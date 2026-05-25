import { Card } from '@/components/ui/card';

export default function TagQualityTrendsPage() {
  return (
    <div className="space-y-6">
      <Card className="p-4">
        <h3 className="mb-2 text-sm font-medium">Cobertura % en el tiempo</h3>
        <p className="text-muted-foreground text-sm">
          Series temporales de cobertura, score y drift requieren historial de{' '}
          <code>tag_quality_runs</code> (la primera corrida del job nightly genera el primer punto).
          Esta vista se llena progresivamente con cada ejecución del cron.
        </p>
      </Card>
      <Card className="p-4">
        <h3 className="mb-2 text-sm font-medium">Drift / Staleness</h3>
        <p className="text-muted-foreground text-sm">
          Detección de recursos que perdieron tags entre meses. Activa cuando hay ≥ 2 meses de
          historia en <code>monthly_spend_by_tag</code>.
        </p>
      </Card>
    </div>
  );
}
