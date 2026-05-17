-- Validación post-deploy: daily_spend_by_tag (deployed 2026-05-16)
--
-- Correr estas 3 queries en el SQL endpoint de Fabric (workspace ws-finaiops-prod,
-- lakehouse lh_focus_data) la primera vez que se valide el deploy, y como rutina
-- de monitoreo cuando haga falta.
--
-- Resultados esperados / interpretación de cada query al final del archivo.

-- =====================================================================
-- 1. ¿La tabla existe y tiene filas en los últimos 35 días?
-- =====================================================================

SELECT
    COUNT(*)               AS rows_,
    COUNT(DISTINCT tag_key) AS keys_,
    MIN(charge_period_start) AS min_d,
    MAX(charge_period_start) AS max_d
FROM daily_spend_by_tag;

-- Esperado:
--   rows_ > 0 (si es 0, algo se rompió en silencio — investigar pipeline)
--   keys_ >= 2 (al menos '_untagged_' + 'Application'; típicamente más)
--   max_d − min_d ≈ 35 días (rolling window funcionando)
--   max_d = HOY UTC o HOY−1 UTC (según hora de corrida vs cutoff del pipeline)


-- =====================================================================
-- 2. Sanity check: tagged + untagged ≈ daily_spend_fact por día
-- =====================================================================
-- NOTA: la suma "tagged" se infla por explode — un cargo con 3 tags se cuenta
-- 3 veces. Para comparar 1:1 contra daily_spend_fact, hay que agrupar por
-- (charge_period_start, sub_account_id, billing_currency) DE UN SOLO tag_key.
-- Este query es proporciones, no equivalencia exacta.

SELECT TOP 7
    charge_period_start,
    SUM(CASE WHEN tag_value = '_untagged_' THEN billed_cost ELSE 0 END) AS untagged,
    SUM(CASE WHEN tag_value <> '_untagged_' THEN billed_cost ELSE 0 END) AS tagged
FROM daily_spend_by_tag
GROUP BY charge_period_start
ORDER BY charge_period_start DESC;

-- Esperado:
--   Filas consecutivas por día (sin gaps)
--   Ratio tagged/untagged razonable para la operación del cliente piloto
--   (típicamente untagged < tagged en clientes con tag policy madura)


-- =====================================================================
-- 3. Cost per Application — el feature que el producto pidió
-- =====================================================================

SELECT
    charge_period_start,
    tag_value AS aplicacion,
    SUM(effective_cost) AS costo,
    SUM(billed_cost)    AS facturado
FROM daily_spend_by_tag
WHERE tag_key = 'Application'
  AND tag_value <> '_untagged_'
  AND charge_period_start >= DATEADD(day, -7, GETDATE())
GROUP BY charge_period_start, tag_value
ORDER BY charge_period_start, costo DESC;

-- Esperado:
--   1 fila por (día, aplicación) en últimos 7 días
--   effective_cost <= billed_cost típicamente (commitments amortizados bajan el effective)
--   Aplicaciones reales del cliente (no '_untagged_')


-- =====================================================================
-- Cuándo correrlo
-- =====================================================================
-- - 1× después del primer deploy (ya hecho 2026-05-16, validación pendiente)
-- - Si llega un cliente nuevo: para confirmar que sus tags llegan al daily
-- - Si product reporta "no veo mi aplicación en daily": queries 1 y 3 detectan
-- - Como monitoreo periódico: query 1 como heartbeat (rows>0)
