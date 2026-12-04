# Sesión 06: preparación y entrega

## Objetivo

Permitir al personal consultar pedidos y avanzar su preparación y entrega.

## Necesita

La sesión 05 terminada y los roles/permisos de la sesión 03.

## Agentes

- `frontend/06-crud.md` para las pantallas de operación.
- `backend/06-crud-backend.md` para pedidos, asignaciones e historial acordados.
- `backend/04-autenticacion-backend.md` para proteger acciones según rol.

## Estados conocidos

Usa estas transiciones: `Recibido` → **En preparación**; domicilio: **Listo para despacho** → **En camino** → **Entregado**; recogida: **Listo para recoger** → **Entregado**. Registra cada cambio en historial. Los pagos tienen estado separado y deben validarse por personal.

Usa rutas Express protegidas por `express-session` y middleware de roles. Las vistas son EJS; las reglas van en Services y los cambios de datos en Models con consultas `pg` parametrizadas y transacciones donde afecten varias tablas. Transferencias deben validarse antes de iniciar preparación y ningún pedido se marca `Entregado` con pago pendiente.

## Haz esto

1. Muestra los pedidos que requieren atención.
2. Permite transiciones Recibido → En preparación; domicilio: Listo para despacho → En camino → Entregado; recogida: Listo para recoger → Entregado.
3. Permite asignar repartidor a pedidos a domicilio y distinguirlos de los pedidos para recoger.
4. Guarda los cambios importantes en el historial.
5. Prueba que cada rol solo pueda realizar las acciones permitidas.

## No hagas

- No agregues estados o transiciones diferentes a las definidas.
- No permitas cambiar pedidos sin comprobar permisos.

## Terminado cuando

El personal puede consultar y actualizar los pedidos permitidos, y los cambios quedan registrados.

## Entrega

Guarda un `entrega.md` con los estados probados, archivos cambiados y decisiones pendientes.
