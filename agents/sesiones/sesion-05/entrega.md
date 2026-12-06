# Entrega — Sesión 05: checkout y creación de pedidos

## Estado

**Completada.** El carrito ahora puede convertirse en un pedido confirmado con
folio, pago pendiente y ticket imprimible. El flujo funciona para invitados y
para clientes registrados, con entrega a domicilio o recogida en sucursal.

No se iniciaron las sesiones 06 a 08. La operación de pedidos, la validación
manual de pagos, el descuento de stock al aceptar y la administración siguen
pendientes en sus sesiones.

## Pantallas y rutas probadas

### Pantallas

| Pantalla | Ruta | Estado comprobado |
|---|---|---|
| Acceso al checkout | `/checkout/acceso` | Invitado o inicio de sesión; carrito vacío redirige a `/carrito` |
| Contacto y entrega | `/checkout/contacto` | Datos de contacto, domicilio con dirección o recogida con sucursal y horario |
| Pago | `/checkout/pago` | Transferencia/depósito y terminal física solo para recogida |
| Confirmación | `/checkout/confirmacion/:folio` | Folio, estado `Recibido`, pago pendiente, resumen y token de invitado |
| Ticket | `/ticket/:folio` | Ticket imprimible con folio, productos, totales y estado del pago |

### Operaciones

| Método | Ruta | Resultado comprobado |
|---|---|---|
| GET | `/checkout/acceso` | Muestra las opciones de invitado y cuenta; exige carrito con productos |
| POST | `/checkout/acceso/invitado` | Continúa el checkout sin crear cuenta |
| GET | `/checkout/contacto` | Precarga datos del cliente registrado y sucursales activas |
| POST | `/checkout/contacto` | Valida contacto, dirección o sucursal/horario y guarda el borrador en sesión |
| GET | `/checkout/pago` | Resume entrega y carrito; ofrece solo los métodos permitidos |
| POST | `/checkout/pago` | Crea el pedido, detalle, pago e historial en una transacción |
| GET | `/checkout/confirmacion/:folio` | Acceso para dueño, personal o invitado con token |
| GET | `/ticket/:folio` | Ticket para dueño, personal o invitado con token |

## Flujo probado

### Invitado con transferencia a domicilio

1. Se agregaron dos conchas de vainilla al carrito.
2. El invitado continuó desde `/checkout/acceso`.
3. Capturó nombre, correo, teléfono, calle, número, colonia, código postal y
   referencias.
4. Eligió transferencia/depósito y confirmó el pedido.
5. El pedido se guardó una sola vez con folio `DD-AAAAMMDD-0001`, estado
   `recibido` y pago `pending`.
6. La confirmación mostró el folio, el aviso de validación manual y el enlace al
   ticket con token.
7. Reenviar el mismo formulario devolvió el mismo folio y no creó un segundo
   pedido.

Datos verificados en PostgreSQL:

- `orders.subtotal = 30.00`, `discount_total = 15.00`, `total = 15.00`.
- `order_items` conserva `Concha de vainilla`, precio unitario `7.50`,
  descuento `50 %`, cantidad `2` y total de línea `15.00`.
- `payments.method = transferencia`, `status = pending`, importe `15.00` y
  referencia textual opcional.
- `order_status_history` inicia con `previous_status = null` y
  `new_status = recibido`.
- El carrito de la sesión quedó vacío.

### Recogida con terminal física

1. Se agregó un producto y se eligió recogida en `Sucursal Demo`.
2. El horario se tomó de las franjas de 30 minutos generadas desde el horario de
   la sucursal.
3. La pantalla de pago ofreció terminal física únicamente para recogida.
4. El pedido se guardó con `delivery_type = recogida`, `branch_id`,
   `pickup_at`, sin dirección de domicilio y con pago `pending`.
5. La referencia de transferencia no se guardó para terminal.
6. La confirmación mostró sucursal, horario y el aviso de pago en terminal antes
   de entregar.

### Errores comprobados

| Caso | Resultado |
|---|---|
| Carrito vacío en acceso, contacto o pago | Redirección a `/carrito` con aviso; no se crea pedido |
| Datos de contacto inválidos | `400` con errores por campo (nombre, correo, teléfono, dirección, C.P.) |
| Sucursal inexistente | `409` con mensaje claro en el campo sucursal |
| Horario con formato inválido | `400` con mensaje de horario válido |
| Horario ya no disponible | `409` con mensaje para elegir otro |
| Terminal en pedido a domicilio | `409`; no se crea pedido y se vuelve al pago |
| Stock insuficiente al confirmar | Redirección al carrito con el mensaje de unidades disponibles; no se crea pedido |
| Producto agotado al confirmar | Redirección al carrito con aviso de agotado; no se crea pedido |
| Token ausente o incorrecto en ticket de invitado | `404` |

### Cliente registrado

- El acceso desde `/checkout/acceso` redirige directo a contacto.
- El pedido guarda `user_id` del cliente.
- El cliente puede abrir la confirmación y el ticket sin token.
- Un invitado distinto no puede abrir el ticket sin el token.

## Archivos cambiados

### Modificados

| Archivo | Cambio |
|---|---|
| `src/app.js` | Locales de fecha/hora y guardado de sesión antes de redirigir |
| `src/middlewares/rateLimit.js` | Límite de intentos para confirmar pedidos |
| `src/models/Product.js` | Consultas con cliente de transacción y bloqueo `FOR UPDATE` |
| `src/routes/index.js` | Montaje de las rutas de checkout |
| `src/services/CartService.js` | Lectura directa de líneas y limpieza del carrito |
| `src/utils/dates.js` | Formato de fecha y hora para confirmación y ticket |
| `views/checkout/cart.ejs` | Botón `Proceder al checkout` habilitado según disponibilidad |
| `README.md` | Rutas y alcance de la sesión 05 |

### Nuevos

| Archivo | Contenido |
|---|---|
| `src/models/Branch.js` | Sucursales activas y búsqueda por id |
| `src/models/Order.js` | Inserción de pedido, detalle, pago e historial; consulta por folio |
| `src/models/Setting.js` | Lectura de configuración de negocio y pagos |
| `src/services/CheckoutService.js` | Contacto, recogida, pago, creación transaccional, folio, token y autorización |
| `src/controllers/CheckoutController.js` | Acceso, contacto, pago, confirmación y manejo de errores |
| `src/controllers/TicketController.js` | Ticket imprimible con autorización |
| `src/validators/checkout.js` | Validación de contacto, entrega y pago con `express-validator` |
| `src/routes/checkout.js` | Rutas del checkout y ticket |
| `src/utils/pickup.js` | Franjas de recogida y resumen de horarios de sucursal |
| `src/middlewares/sessionPersistence.js` | Guarda la sesión antes del redirect para no perder carrito o flash |
| `views/checkout/access.ejs` | Elección invitado/cuenta |
| `views/checkout/contact.ejs` | Formulario de contacto, domicilio y recogida |
| `views/checkout/payment.ejs` | Selección de pago y resumen |
| `views/checkout/confirmation.ejs` | Confirmación con folio, estados y token de invitado |
| `views/checkout/ticket.ejs` | Ticket imprimible |
| `views/partials/checkout-progress.ejs` | Indicador de pasos del checkout |
| `public/js/checkout.js` | Cambio de modalidad, sucursal/horario, pago y bloqueo de doble envío |
| `tests/checkout.test.js` | Pruebas de integración del checkout, pedidos, stock, pagos y ticket |

## Decisiones aplicadas

- **Acceso:** invitado y cliente registrado usan el mismo checkout. El invitado
  recibe un token aleatorio de 64 caracteres; el cliente queda ligado por
  `user_id`.
- **Contacto:** nombre, correo y teléfono son obligatorios para ambos. Domicilio
  exige calle, número exterior, colonia y código postal de 5 dígitos; recogida
  exige sucursal activa y horario vigente.
- **Entrega:** el horario de recogida se calcula en el servidor desde el
  `schedule` JSON de la sucursal, en franjas de 30 minutos y zona
  `America/Mexico_City`. El backend vuelve a validar la sucursal y el horario al
  crear el pedido.
- **Pagos:** solo `transferencia` y `terminal`. Ambos inician en `pending`.
  Transferencia queda pendiente de validación manual; terminal solo se acepta
  para recogida y también queda pendiente hasta que el personal la valide. No
  hay pasarela, datos de tarjeta ni validación anticipada.
- **Pedido:** se crea en estado `recibido`, con historial inicial. El estado del
  pedido y el estado del pago se guardan por separado.
- **Precios:** se conserva el nombre y el precio final de cada producto al
  comprar, incluido el porcentaje de descuento aplicado. `subtotal` suma precios
  base, `discount_total` suma descuentos y `total = subtotal - discount_total`.
  No se agregan impuestos ni costo de envío.
- **Stock:** se vuelve a comprobar dentro de la transacción con bloqueo de las
  filas de producto. Si no alcanza o el producto está agotado/inactivo, se
  revierte todo y se informa en el carrito. El stock vendible se descuenta hasta
  que el pedido se acepte en la sesión 06.
- **Transacción:** pedido, detalle, pago e historial se insertan juntos. Si falla
  cualquier paso, no quedan registros parciales.
- **Folio y token:** folio legible `DD-AAAAMMDD-0001` generado con bloqueo de
  asesoría por día; token de 32 bytes en hexadecimal. El token se guarda también
  en la sesión del invitado para permitir la consulta.
- **Doble envío:** el formulario se bloquea al enviar y el servidor conserva el
  último folio por `submissionId` en la sesión; un reenvío devuelve el mismo
  pedido sin duplicarlo.
- **Autorización:** la confirmación y el ticket permiten dueño, personal
  (`empleado`, `cocina`, `repartidor`, `administrador`) o token correcto. Un
  invitado sin token recibe `404`.

## Verificaciones ejecutadas

Entorno:

- Docker Engine `28.5.1`.
- Backend `node:26-alpine` y PostgreSQL 16 Alpine.

Pruebas automatizadas:

```powershell
docker compose build backend
docker compose run --rm backend npm test
```

Resultado final:

```text
tests 28
pass 28
fail 0
```

Incluye las pruebas previas de acceso, catálogo, carrito y base de datos, más las
nuevas de checkout:

- Checkout con carrito vacío.
- Errores de contacto y dirección.
- Sucursal inexistente, horario inválido y horario agotado.
- Invitado con transferencia a domicilio, folio, token, ticket y pedido único.
- Recogida con terminal física y rechazo de terminal a domicilio.
- Stock insuficiente y producto agotado al confirmar.
- Cliente registrado con pedido asociado y ticket sin token.
- Autorización del ticket por token y rechazo de terceros.

Comprobación en vivo del backend:

```text
GET /health -> 200
{"status":"ok","environment":"development","timezone":"America/Mexico_City",...}
```

Limpieza: las pruebas restauran el stock del seed (`20`) y eliminan los pedidos y
sesiones temporales que crean.

## Pendientes

- **Sesión 06:** aceptar pedidos y descontar stock vendible en la misma
  transacción; validar o rechazar pagos manualmente; transiciones de estado,
  cocina, reparto y entrega.
- **Sesión 07:** administración de productos, categorías, promociones e
  inventario.
- **Sesión 08:** dashboard, reportes y endurecimiento final de seguridad.
- El historial de pedidos del cliente (`/mis-pedidos`) y las notificaciones por
  correo no forman parte de esta sesión; el correo se captura, pero el envío real
  queda pendiente.
- Siguen fuera de alcance: pasarelas o bancos, datos de tarjeta, comprobantes
  adjuntos, impuestos, costo de envío, cancelaciones y reembolsos.
