# Sesión 05: checkout y creación de pedidos

## Objetivo

Pasar del carrito a un pedido confirmado y mostrar su comprobante.

## Necesita

Las sesiones 03 y 04 terminadas.

## Agentes

- `frontend/06-crud.md` para las pantallas del checkout y el ticket.
- `backend/06-crud-backend.md` para registrar el pedido y sus datos relacionados.
- `backend/04-autenticacion-backend.md` para mantener el flujo permitido de invitado/cuenta.

## Reglas del proyecto

El checkout recopila contacto, modalidad (domicilio con dirección o recogida con sucursal y horario) y método de pago. Solo se permite transferencia/depósito con posible validación manual o terminal física en sucursal. No marques un pago como validado antes de que corresponda; no hay pasarela ni datos de tarjeta.

Usa vistas EJS y formularios hacia rutas Express. Los Controllers llaman Services; Models acceden a PostgreSQL mediante `pg`. Valida entradas con `express-validator` y usa transacciones para guardar pedido y detalle sin registros parciales.

Para clientes e invitados pide nombre, correo y teléfono; dirección para domicilio, o sucursal/horario para recoger. Conserva en el pedido el nombre y precio de cada producto al comprar. Total sin impuestos ni costo de envío. El pedido inicia en `Recibido`; pago y estado se guardan por separado. Transferencia requiere validación manual antes de preparación; terminal solo se ofrece en recogida y se valida antes de entregar. La referencia de transferencia es texto opcional, sin adjuntos.

## Haz esto

1. Conecta los datos de contacto y la elección entre domicilio o recogida.
2. Para domicilio, registra la dirección; para recogida, la sucursal y el horario.
3. Ofrece solo transferencia/depósito o pago en terminal física.
4. Comprueba el stock en el backend antes de crear el pedido.
5. Guarda el pedido, sus productos, el método de pago y genera su folio y ticket.
6. Prueba el flujo con carrito vacío y con stock insuficiente.

## No hagas

- No conectes bancos ni pasarelas de pago.
- No ofrezcas terminal física para pedidos a domicilio.
- No guardes datos de tarjetas ni marques un pago como validado antes de que corresponda.
- No agregues impuestos, costo de envío, pasarelas ni campos comerciales fuera de las reglas predeterminadas.
- No agregues cancelaciones, reembolsos, impuestos, costo de envío ni pasarelas.

## Terminado cuando

Un pedido válido se guarda una sola vez, aparece su folio y ticket, y el flujo informa claramente los errores de datos o stock.

## Entrega

Guarda un `entrega.md` con el flujo probado, archivos cambiados y pendientes.
