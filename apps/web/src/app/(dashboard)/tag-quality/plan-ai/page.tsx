import { Card } from '@/components/ui/card';

export default function TagQualityPlanAiPage() {
  return (
    <div className="space-y-6">
      <Card className="p-4">
        <h3 className="mb-2 text-sm font-medium">Plan IA</h3>
        <p className="text-muted-foreground text-sm">
          Esta sección embebe un mini-chat con scope de Tag Quality. Se conecta al endpoint{' '}
          <code>/api/chat</code> con un system prompt específico que la habilita a usar la tool{' '}
          <code>compute_tag_quality_findings</code>.
        </p>
        <p className="text-muted-foreground mt-2 text-sm">
          Implementación completa en Phase 8 (chat IA streaming).
        </p>
      </Card>

      <Card className="p-4">
        <h3 className="mb-2 text-sm font-medium">Prompts sugeridos</h3>
        <ul className="text-muted-foreground space-y-2 text-sm">
          <li>• ¿Cuál es mi mayor problema de gobernanza ahora mismo?</li>
          <li>• ¿Qué arreglo primero por impacto en visibility?</li>
          <li>• Plan de tagging para subir el score 20 puntos en Q2.</li>
          <li>• ¿Hay tags que ya no se usan en ningún recurso reciente?</li>
          <li>• Compará mi tagging entre la sub FinOps y CLIENTES-PROD.</li>
        </ul>
      </Card>
    </div>
  );
}
