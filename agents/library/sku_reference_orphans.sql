-- Detector de huérfanos para agents/library/sku_reference.json
--
-- Devuelve SKUs que aparecen en silver_focus_cost (categoría Compute) y que
-- NO están mapeados en sku_reference. Si devuelve ≥ 1 fila → correr
-- agents/scripts/fetch-sku-reference.mjs para refrescar la tabla.
--
-- Asume que sku_reference está cargada como tabla/vista accesible desde el
-- mismo motor que silver_focus_cost. Si vive sólo como JSON en disco, este
-- query es la versión conceptual — el job de validación tiene que cargarla
-- en una tabla temporal antes de correrlo.
--
-- Cadence sugerida: semanal (lunes). Salida → mail/Slack al data engineer.

SELECT
    s.SkuId,
    COUNT(*) AS charge_rows,
    SUM(s.EffectiveCost) AS effective_cost_30d,
    MIN(s.BillingPeriodStart) AS first_seen,
    MAX(s.BillingPeriodStart) AS last_seen
FROM silver_focus_cost s
LEFT JOIN sku_reference r
    ON s.SkuId = r.sku_id
WHERE r.sku_id IS NULL                                  -- no mapeado
    AND s.ServiceCategory = 'Compute'                   -- sólo compute (storage/network no necesitan SKU ref)
    AND s.ChargeCategory IN ('Usage', 'Purchase')       -- excluir Tax/Adjustment/Credit/Refund
    AND s.BillingPeriodStart >= DATEADD(day, -30, GETDATE())  -- último mes
GROUP BY s.SkuId
HAVING SUM(s.EffectiveCost) > 10                        -- ignorar SKUs marginales (<$10/mes)
ORDER BY effective_cost_30d DESC;
