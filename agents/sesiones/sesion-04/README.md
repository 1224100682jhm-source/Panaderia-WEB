# Sesión 04: catálogo público y carrito

## Objetivo

Mostrar productos disponibles desde la fuente de datos acordada y permitir armar un carrito.

## Necesita

La sesión 02 terminada y el contrato de catálogo acordado en la sesión 01.

## Agentes

- `frontend/02-arquitecto.md` para respetar los contratos de catálogo y carrito.
- `frontend/06-crud.md` para las pantallas y acciones del catálogo/carrito.
- `backend/06-crud-backend.md` para consulta de catálogo y operaciones de carrito acordadas.

## Reglas del proyecto

La consulta de catálogo, categorías, promociones y carrito es pública. Los productos tienen nombre, descripción, categoría, precio base, descuento y stock vendible. El precio final aplica el mayor descuento válido (0–100 %), sin acumular promociones, redondeado a dos decimales. Un producto agotado no se puede agregar ni comprar.

Construye las páginas como vistas EJS servidas por Express 5 y conserva el HTML existente. Usa Bootstrap 5.3 cuando haga falta. Mantén MVC con Services y Models que consultan PostgreSQL con `pg`; valida datos en backend.

El carrito se guarda en la sesión PostgreSQL por 7 días. El stock se valida en backend y se descuenta al aceptar el pedido; registra precio y nombre históricos en el detalle. Usa los defaults sin solicitar aprobación.

## Haz esto

1. Conecta el catálogo, las categorías y las promociones que estén definidas.
2. Permite agregar, cambiar cantidad y quitar productos del carrito.
3. Muestra el total y la cantidad de cada producto en el carrito.
4. Comprueba disponibilidad antes de agregar y vuelve a comprobarla al consultar los datos.
5. Conserva las pantallas HTML existentes y prueba productos agotados y carrito vacío.

## No hagas

- No permitas confirmar productos agotados.
- No acumules promociones ni alteres la fórmula de precio predeterminada.
- No guardes el carrito en un lugar distinto al acordado en la sesión 01.

## Terminado cuando

El catálogo y el carrito funcionan con los datos acordados y sus estados vacío, disponible y agotado se muestran correctamente.

## Entrega

Guarda un `entrega.md` con las pantallas y operaciones probadas, archivos cambiados y pendientes.
