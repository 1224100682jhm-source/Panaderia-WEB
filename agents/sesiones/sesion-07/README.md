# Sesión 07: administración de productos e inventario

## Objetivo

Permitir que el personal autorizado mantenga el catálogo y las existencias.

## Necesita

Las sesiones 02 y 03 terminadas.

## Agentes

- `frontend/06-crud.md` para las pantallas de catálogo e inventario.
- `backend/06-crud-backend.md` para productos, promociones e inventario aprobados.
- `backend/04-autenticacion-backend.md` para comprobar los permisos administrativos.

## Reglas del proyecto

El alcance administrativo incluye productos, categorías, precios, promociones y productos de temporada, además de inventario de materias primas y alertas de stock bajo. Separa materias primas de productos disponibles para venta. Los campos, permisos y reglas específicas de inventario deben aprobarse antes de implementarlos.

Usa Routes/Controllers/Services/Models de Express MVC. Las vistas existentes se integran con EJS y Bootstrap 5.3 cuando sea necesario; Models usan PostgreSQL 16 mediante `pg`. El stock de productos para venta es un entero separado del inventario de materias primas; las materias primas usan cantidad, unidad y mínimo configurable, sin recetas automáticas. Descuentos de 0–100 %, promociones no acumulables, precio redondeado a dos decimales.

## Haz esto

1. Conecta las pantallas existentes para productos, categorías, precios y promociones.
2. Permite crear, editar y desactivar productos según los permisos aprobados.
3. Conecta la disponibilidad del producto con el stock para que el catálogo público se actualice.
4. Implementa el inventario de materias primas y las alertas solo con reglas aprobadas.
5. Prueba las validaciones, los permisos y el caso de producto agotado.

## No hagas

- Aplica descuentos y stock según los defaults; no acumules promociones ni derives piezas vendibles de materias primas.
- No mezcles el inventario de materias primas con las piezas disponibles para vender.
- No cambies las pantallas actuales sin necesidad y aprobación.

## Terminado cuando

Los cambios autorizados se guardan y el catálogo refleja la disponibilidad actualizada.

## Entrega

Guarda un `entrega.md` con las operaciones probadas, archivos cambiados y pendientes.
