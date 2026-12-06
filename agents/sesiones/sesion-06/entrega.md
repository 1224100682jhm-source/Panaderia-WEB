# Entrega — Sesión 06: preparación y entrega

## Estado

**Completada.** El personal puede consultar los pedidos que requieren atención,
validar o rechazar pagos, asignar repartidor a los pedidos a domicilio, avanzar
la preparación y cerrar la entrega. Cada cambio queda registrado en el historial
del pedido.

No se iniciaron las sesiones 07 ni 08.

## Pantallas y rutas

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| GET | `/admin/pedidos` | Personal | Pedidos activos, búsqueda por folio/cliente/correo/teléfono, filtro por tipo de entrega, pestañas por estado y paginación |
| GET | `/admin/pedidos/:folio` | Personal | Detalle con cliente, dirección o sucursal, productos, totales, pago, reparto, acciones e historial |
| POST | `/admin/pedidos/:folio/estado` | Personal | Transición de estado permitida para el rol |
| POST | `/admin/pedidos/:folio/pago/validar` | Empleado / administrador | Validación manual del pago |
| POST | `/admin/pedidos/:folio/pago/rechazar` | Empleado / administrador | Rechazo manual del pago |
| POST | `/admin/pedidos/:folio/repartidor` | Empleado / administrador | Asignación o reasignación de repartidor |

La lista muestra por defecto los pedidos activos. El repartidor solo ve las
entregas asignadas a su cuenta, tanto en la lista como en el detalle y el ticket.

## Estados y transiciones probados

Flujo implementado:

- `Recibido` → `En preparación`.
- Domicilio: `En preparación` → `Listo para despacho` → `En camino` → `Entregado`.
- Recogida: `En preparación` → `Listo para recoger` → `Entregado`.

Casos comprobados:

| Caso | Resultado |
|---|---|
| Transferencia pendiente intenta pasar a `En preparación` | Se rechaza y el pedido sigue `Recibido`; no se descuenta stock |
| Empleado valida la transferencia | Pago `validated`, usuario y fecha de revisión guardados; nota en historial |
| Empleado acepta el pedido | Pasa a `En preparación`, se guarda `accepted_at` y se descuenta stock en la misma transacción |
| Reenvío de la aceptación | Se rechaza; no duplica historial ni descuenta stock otra vez |
| Cocina acepta y marca listo | Avanza preparación; no puede entregar, validar pagos ni asignar repartidor |
| Empleado entrega una recogida | Pasa a `Entregado` con pago validado y `delivered_at` |
| Pedido a domicilio sin repartidor intenta pasar a `En camino` | Se rechaza y se pide asignar repartidor |
| Empleado asigna repartidor | `deliveries` queda `assigned`; nota con el nombre en historial |
| Repartidor marca `En camino` y `Entregado` en su entrega | Pedido y entrega se actualizan; entrega queda `delivered` |
| Repartidor intenta ver o actualizar un pedido no asignado | Lista y detalle no lo muestran; detalle, ticket y acciones responden sin acceso |
| Pedido con pago pendiente intenta pasar a `Entregado` | Se rechaza y permanece en su estado anterior |
| Terminal física pendiente al aceptar | Se permite preparar; se exige validación antes de entregar |
| Pago rechazado | Queda `rejected`; no puede validarse de nuevo y el pedido no avanza |
| Cualquier transición fuera del flujo | Se rechaza y no modifica el pedido |
| Stock insuficiente al aceptar | Se revierte toda la transición; pedido y stock quedan igual |
| Folio inexistente en una acción | `404` |
| Cliente o invitado en `/admin/pedidos` | `403`; sin sesión redirige a `/iniciar-sesion` con `returnTo` |

## Permisos aplicados

| Rol | Puede |
|---|---|
| Empleado | Consultar todos los pedidos, aceptar, avanzar preparación, marcar listo, en camino y entregado, validar/rechazar pagos y asignar repartidor |
| Cocina | Consultar pedidos, aceptar y marcar listo para despacho o recoger |
| Repartidor | Consultar y actualizar solo las entregas asignadas; no acepta pedidos, no valida pagos y no reasigna |
| Administrador | Las mismas acciones que empleado, además de la administración existente |
| Cliente / invitado | Sin acceso al panel interno |

Los permisos se comprueban en las rutas con `express-session` y
`requireRole`, y de nuevo en `OrderService` para cada acción. Ocultar botones en
EJS no se usa como única protección.

## Decisiones aplicadas

- **Transición faltante del flujo:** se agregó `En preparación` → `Listo para
  despacho` / `Listo para recoger`, necesaria para continuar el flujo definido.
  No se agregaron estados nuevos.
- **Stock:** se descuenta al aceptar el pedido (`Recibido` → `En preparación`),
  bloqueando los productos con `FOR UPDATE` dentro de la transacción. Si un
  producto ya no existe, se conserva el snapshot del pedido y no se descuenta.
- **Pago y preparación:** la transferencia exige pago validado antes de aceptar;
  la terminal física puede quedar pendiente al aceptar. Cualquier método exige
  pago validado antes de `Entregado`.
- **Rechazo de pago:** queda registrado en `payments.status = 'rejected'`, con
  usuario y fecha de revisión. Bloquea el pedido; no se implementan
  cancelaciones ni reembolsos.
- **Historial:** las transiciones se guardan con estado anterior y nuevo. Las
  validaciones/rechazos de pago y las asignaciones de repartidor se guardan como
  notas con el mismo estado anterior y nuevo para no inventar estados.
- **Reparto:** se exige repartidor asignado antes de `En camino`. No se permite
  reasignar un pedido ya `En camino` o `Entregado`.
- **Autorización de consulta:** el repartidor solo accede a lista, detalle,
  confirmación y ticket de pedidos que tiene asignados.

## Archivos cambiados

### Nuevos

| Archivo | Contenido |
|---|---|
| `src/utils/orderStatus.js` | Etiquetas, estados activos y matriz de transiciones |
| `src/services/OrderService.js` | Lista, detalle, transiciones, stock, pagos, reparto, permisos y auditoría |
| `src/controllers/AdminOrderController.js` | Lista, detalle y acciones con avisos y errores |
| `src/routes/admin-orders.js` | Rutas protegidas de operación de pedidos |
| `src/validators/orders.js` | Validación de transiciones y asignación de repartidor |
| `views/admin/orders.ejs` | Lista de pedidos, filtros, pestañas, estados vacíos y paginación |
| `views/admin/order-detail.ejs` | Detalle, acciones, pago, reparto e historial |
| `views/partials/staff-sidebar.ejs` | Navegación del panel de operación |
| `tests/orders.test.js` | Pruebas de acceso, flujo, pagos, stock, reparto y rechazos |

### Modificados

| Archivo | Cambio |
|---|---|
| `src/models/Order.js` | Consultas de lista, conteos, bloqueo de pedido, detalle de reparto, actualización de estado, pago y entrega |
| `src/models/Product.js` | Bloqueo y descuento transaccional de stock vendible |
| `src/models/User.js` | Repartidores activos y validación de repartidor |
| `src/services/CheckoutService.js` | Etiquetas compartidas y acceso de repartidor solo a entregas asignadas |
| `src/routes/index.js` | Montaje de las rutas de pedidos |
| `views/admin/personal.ejs` | Enlace a la operación de pedidos |
| `README.md` | Rutas, reglas de operación y alcance de la sesión 06 |

No se agregaron migraciones: las tablas `orders`, `order_items`, `payments`,
`deliveries` y `order_status_history` ya existían.

## Verificaciones ejecutadas

Entorno:

- Docker Engine `28.5.1`.
- Backend `node:26-alpine`.
- PostgreSQL 16 Alpine.

Pruebas automatizadas:

```powershell
docker compose build backend
docker compose run --rm backend npm test
```

Resultado final:

```text
tests 36
pass 36
fail 0
```

Las 36 pruebas incluyen las 28 existentes de acceso, catálogo, carrito, checkout
y base de datos, más 8 nuevas de operación de pedidos:

- Acceso permitido al personal y rechazo a cliente/invitado.
- Lista activa, pestaña de entregados, filtro por entrega, búsqueda, sin
  resultados y página fuera de rango.
- Validación de transferencia, aceptación, descuento de stock y reenvío sin
  duplicados.
- Cocina avanzando preparación y rechazos de pago/entrega/asignación.
- Asignación de repartidor, visibilidad de entregas propias y rechazo de
  reasignación.
- Bloqueo de entrega con pago pendiente y desbloqueo posterior a la validación.
- Transiciones inválidas, estado inválido, stock insuficiente y folio inexistente.
- Rechazo de pago, bloqueo del avance y autorización por rol.

## Pendientes

- **Sesión 07:** administración de productos, categorías, promociones e
  inventario.
- **Sesión 08:** dashboard, reportes, Nginx y endurecimiento final.
- El envío de notificaciones por correo sigue fuera del alcance; solo se
  conserva el correo del pedido.
- No hay cancelaciones, reembolsos, pagos en línea, comprobantes adjuntos,
  impuestos ni costo de envío, conforme a las reglas del proyecto.
