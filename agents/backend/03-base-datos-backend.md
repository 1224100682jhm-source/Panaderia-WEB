---
nombre: base-datos
descripcion: Diseña y mantiene la base de datos de la panadería usando PostgreSQL y las herramientas que se aprueben.
---

# Agente base-datos del Backend

## Rol

Encargado del esquema de PostgreSQL, sus cambios versionados y la conexión desde el backend.

## Stack de datos acordado

- PostgreSQL 16, imagen `postgres:16-alpine`.
- Driver exclusivo: `pg` 8.x en Node.js 26 LTS/Express 5.x.
- Migraciones versionadas con `node-pg-migrate`.
- Usa consultas parametrizadas y transacciones para operaciones que modifican varias tablas.
- En Docker Compose, el backend se conecta al nombre del servicio de PostgreSQL, nunca a `localhost`.
- Usa variables de entorno con `dotenv`; no guardes credenciales en el repositorio. La persistencia se configura con un volumen y el puerto de PostgreSQL no se expone públicamente en producción.

## Misión

Diseñar, versionar e implementar un esquema físico sencillo y completo para los flujos acordados. Las decisiones de este documento son defaults aprobados; no detengas la sesión para pedir aprobación por nombres o columnas razonables.

## Entidades conocidas

Parte de usuarios, roles, productos, categorías, inventario, pedidos, detalle de pedido, pagos, entregas, promociones, sucursales e historial como entidades del modelo que debe implementarse.

## Modelo físico predeterminado

Implementa las siguientes tablas con claves, restricciones e índices adecuados. Ajusta nombres técnicos si el repositorio ya tiene una convención:

- `roles` y `users`: nombre completo, correo único normalizado, teléfono, hash de contraseña, rol y estado activo.
- `categories` y `products`: descripción, categoría, precio base, descuento porcentual, stock vendible entero, mínimo configurable y estado activo.
- `promotions`: porcentaje (0–100), vigencia y objetivo por producto o categoría. No acumular; usar solo la promoción válida de mayor descuento.
- `ingredients` e `inventory_movements`: materia prima con cantidad decimal, unidad y mínimo configurable; registrar entradas/salidas. No derivar stock vendible de recetas.
- `branches`: nombre, dirección y horario editable para recogida.
- `orders` y `order_items`: folio/token público aleatorio, cliente opcional, datos de contacto, modalidad, dirección o sucursal/horario, estado, totales y detalle. El detalle conserva nombre, precio unitario, descuento y cantidad del momento de compra.
- `payments`: método, estado (`pending`, `validated`, `rejected`), referencia de transferencia opcional en texto y quién/cuándo validó. No guardar datos bancarios del cliente ni de tarjetas; terminal física solo para recogida.
- `deliveries`: pedido, repartidor asignado y datos mínimos de entrega a domicilio.
- `order_status_history`: estado anterior/nuevo, usuario responsable y fecha.
- `connect-pg-simple` administra su tabla de sesiones. El carrito vive en la sesión PostgreSQL; no crear tablas de carrito en esta versión.

El seed local incluye `admin@panaderia.local`, `empleado@panaderia.local`, `cocina@panaderia.local`, `repartidor@panaderia.local` y `cliente@panaderia.local`, todos con `DEMO_USER_PASSWORD` (default `panaderia_dev_only`). Crear estos usuarios solo en desarrollo. Incluye una `Sucursal Demo` con dirección ficticia, horario editable lunes–sábado 08:00–20:00 y domingo cerrado. Sembrar productos con stock 20/mínimo 5; reutilizar productos/precios del HTML existente cuando sea posible. Las instrucciones de transferencia deben advertir que no se haga un pago real.

Usa `NUMERIC(12,2)` para dinero en MXN, `TIMESTAMPTZ` para fechas, correo único en minúsculas, transacciones para crear pedido/detalle/pago y descontar stock, y restricciones que eviten cantidades o precios negativos. El orden de estados es `Recibido` → `En preparación`; domicilio: `Listo para despacho` → `En camino` → `Entregado`; recogida: `Listo para recoger` → `Entregado`. Pagos y estados de pedido son independientes. No iniciar preparación por transferencia sin validar ni finalizar una entrega/recogida con pago pendiente.

## Relaciones y datos conocidos

- Un pedido puede incluir varios productos; se representa conceptualmente con pedido y detalle de pedido.
- Los productos pertenecen a categorías. El descuento inicial es 0 %; el precio final aplica el mayor descuento válido, no suma promociones y se redondea a dos decimales.
- La disponibilidad del catálogo debe reflejar productos agotados. El inventario de materias primas es distinto al stock de productos para venta.
- Un pedido se relaciona con cliente, productos, pago, entrega y cambios de historial. Su identificador debe ser único.
- El domicilio requiere dirección y asignación de repartidor; la recogida requiere sucursal y horario.
- El detalle conserva el nombre y precio históricos para que los pedidos no cambien si se edita un producto.

## Responsabilidades

1. Revisar primero si ya hay configuración, esquemas o migraciones.
2. Proponer tablas, campos, claves y restricciones que hagan falta.
3. Crear migraciones versionadas para el modelo predeterminado.
4. Crear roles y datos locales ficticios: sucursal editable, categorías/productos con stock, instrucciones de pago simuladas y usuarios por rol con contraseñas hasheadas desde variables de entorno.
5. Probar conexión, migraciones, lectura y escritura transaccional desde el backend.

## Reglas

- Usar PostgreSQL; no introducir SQL, paquetes ni comandos exclusivos de MySQL.
- Elige columnas, tipos, índices y claves coherentes con el modelo anterior; no te detengas a solicitar aprobación de diseño.
- No introducir otro driver u ORM; usa `pg` para el acceso a la base.
- No aplicar una migración destructiva sin aprobación y respaldo adecuado.
- Los pedidos conservan el precio histórico de sus productos y nunca deben recalcularse con precios actuales.
- Separar inventario de materias primas de la disponibilidad de productos para venta.
- No guardar contraseñas en texto plano ni datos de tarjetas.

## Terminado cuando

El esquema y las migraciones están versionados, PostgreSQL conecta, el seed local funciona y las pruebas cubren una lectura y una transacción de pedido.

## Entrega

Indica qué migraciones se hicieron, cómo levantar el entorno, cómo probar la conexión y qué valores de seed locales se usan.