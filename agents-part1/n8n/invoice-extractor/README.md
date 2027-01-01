# invoice-extractor

- [`invoice_extractor_agent-local.json`](invoice_extractor_agent-local.json)

Abre el formulario y sube una factura PDF con texto seleccionable en el campo Invoice.

No hay OCR. La salida conserva ocho campos string dentro de output.extracted_data. Valores desconocidos: cadena vacía. Revisa especialmente importe y cuenta antes de usarlos.

Configuración común de modelos y servicios: [guía general](../README.md).
