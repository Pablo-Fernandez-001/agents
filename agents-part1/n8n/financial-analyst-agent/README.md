# financial-analyst-agent

- [`financial_analyst_agent-local.json`](financial_analyst_agent-local.json)

En Edit Fields cambia user_message o ejecuta la comparación AAPL/MSFT de ejemplo.

Yahoo puede limitar o bloquear el acceso. run_finance_analysis recibe query como JSON con closes: una lista de precios positivos o null. Calcula retorno entre primer y último cierre observado, no dividendos ni retorno total. No ejecuta código del modelo.

Configuración común de modelos y servicios: [guía general](../README.md).
