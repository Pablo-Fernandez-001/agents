# customer-support-agent

- [`customer-support-local.json`](customer-support-local.json)

Importa el flujo, selecciona Ollama y abre el chat. Prueba: consulta el estado del pedido ORD-001.

Los pedidos son ficticios. search_orders y get_order_status reciben query como JSON con order_id o customer_email. No hay cobros ni reembolsos reales. Memoria de conversación local, no permanente.

Configuración común de modelos y servicios: [guía general](../README.md).
