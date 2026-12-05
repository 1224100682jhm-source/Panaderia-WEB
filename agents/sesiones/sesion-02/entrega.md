# Entrega — Sesión 02

## Estado

**Completada.** La base del backend, las dependencias, el esquema versionado, la
tabla de sesiones, el seed local y el entorno Docker con PostgreSQL 16 y Node 26
Alpine quedaron implementados y verificados.

No se iniciaron las sesiones 03 a 08. Las pantallas HTML de la demo se conservan
sin cambios; su migración a EJS corresponde a sesiones posteriores.

## Archivos y cambios

| Archivo / carpeta | Tipo | Contenido |
|---|---|---|
| `package.json` | Nuevo | Dependencias del stack acordado y scripts `start`, `dev`, `db:migrate`, `db:migrate:down`, `db:seed` y `test` |
| `package-lock.json` | Nuevo | Lockfile generado con npm 11; 127 paquetes y 0 vulnerabilidades reportadas por npm |
| `.env.example` | Nuevo | Variables locales ficticias; `.env` queda fuera de Git |
| `.gitignore` | Nuevo | Excluye `node_modules`, `.env`, logs y cobertura |
| `.dockerignore` | Nuevo | Evita copiar `node_modules`, `.env`, `.git` y materiales de sesiones al contenedor |
| `Dockerfile` | Nuevo | Imagen `node:26-alpine`, `npm ci`, usuario `node`, puerto interno 3000 |
| `docker-compose.yml` | Nuevo | Servicios `db` (`postgres:16-alpine`) y `backend`, volumen `pgdata`, red interna y healthchecks; sin puertos publicados al host |
| `migrations/1796342400000_initial-schema.js` | Nuevo | Modelo físico completo, restricciones, índices y triggers de `updated_at` |
| `migrations/1796342401000_session-table.js` | Nuevo | Tabla `session` compatible con `connect-pg-simple` |
| `scripts/migrate.js` | Nuevo | Runner programático de `node-pg-migrate` con espera de PostgreSQL |
| `seeds/dev.js` | Nuevo | Seed idempotente de roles, cuentas, catálogo, promoción, inventario, sucursal y configuración |
| `src/config/env.js` | Nuevo | Carga de `dotenv`, defaults locales y URL de conexión |
| `src/config/db.js` | Nuevo | Pool `pg`, consultas parametrizadas, transacciones y espera de conexión |
| `src/config/session.js` | Nuevo | `express-session` con almacén PostgreSQL, cookie de 7 días y `rolling` |
| `src/app.js` | Nuevo | Bootstrap Express 5, EJS, `helmet`, estáticos y sesión |
| `src/server.js` | Nuevo | Arranque HTTP y cierre ordenado |
| `src/controllers/HomeController.js` | Nuevo | Vista inicial mínima de la base |
| `src/controllers/HealthController.js` | Nuevo | Endpoint `/health` con comprobación real de PostgreSQL |
| `src/routes/index.js` | Nuevo | Rutas `/` y `/health` |
| `src/middlewares/errors.js` | Nuevo | Respuestas comunes 404/500 para HTML y JSON |
| `views/home.ejs` | Nuevo | Página mínima de la base del backend |
| `views/errors/404.ejs`, `views/errors/500.ejs` | Nuevo | Vistas de error |
| `public/css/app.css` | Nuevo | Estilo mínimo para las vistas base |
| `tests/database.test.js` | Nuevo | Pruebas de conexión, lectura del seed, sesiones y pedido transaccional |
| `scripts/panaderia.ps1` | Nuevo | Menú interactivo de PowerShell para instalar, iniciar, detener, migrar, sembrar, probar y diagnosticar el entorno |
| `panaderia.cmd` | Nuevo | Lanzador de doble clic para el menú en Windows |
| `README.md` | Nuevo | Instrucciones de ejecución local, comandos, cuentas demo, estructura y uso del menú |

## Modelo implementado

Tablas creadas:

`roles`, `users`, `categories`, `products`, `promotions`, `ingredients`,
`inventory_movements`, `branches`, `orders`, `order_items`, `payments`,
`deliveries`, `order_status_history`, `settings`, `session` y la tabla de control
`pgmigrations`.

Puntos aplicados:

- Dinero con `NUMERIC(12,2)`, cantidades de materia prima con `NUMERIC(12,3)` y
  fechas con `TIMESTAMPTZ`.
- Correos en minúsculas con índice único en `lower(email)`; SKU único y
  categorías únicas sin distinguir mayúsculas.
- Restricciones para stock y precios no negativos, cantidades positivas,
  descuentos entre 0 y 100, una promoción por producto **o** categoría, y datos
  obligatorios según `domicilio` o `recogida`.
- Estados de pedido y estados de pago separados, con los valores acordados.
- `order_items` conserva nombre, precio unitario, descuento y cantidad del
  momento de compra.
- No se creó tabla de carrito: el carrito vivirá en `req.session.cart`, dentro de
  la tabla `session`.
- No se agregaron columnas de impuestos, envío, cancelación ni reembolso.
- Contraseñas del seed con `bcryptjs` (costo 12), nunca en texto plano.

### Decisión documentada: totales del pedido

La sesión 01 tenía dos formulaciones incompatibles: una indicaba
`subtotal = suma(line_total)` y `total = subtotal`, y otra imponía
`total = subtotal - discount_total`. Para que la base tenga una sola regla
coherente se implementó:

- `subtotal`: suma de precios base antes de descuentos.
- `discount_total`: suma de descuentos aplicados.
- `total`: `subtotal - discount_total`.
- `order_items.line_total`: precio final de la línea después del descuento.

La restricción `orders_totals_check` obliga a que `total = subtotal -
discount_total` y evita que el descuento supere al subtotal. Esta es la única
interpretación que satisface la restricción física documentada para `orders`.

## Datos locales sembrados

- 5 roles: `cliente`, `empleado`, `cocina`, `repartidor`, `administrador`.
- 5 cuentas demo, todas con contraseña ficticia `panaderia_dev_only`:
  `admin@panaderia.local`, `empleado@panaderia.local`, `cocina@panaderia.local`,
  `repartidor@panaderia.local` y `cliente@panaderia.local`.
- 4 categorías: Pan dulce, Pan salado, Pasteles y Bebidas.
- 5 productos con stock 20 y mínimo 5: Concha de vainilla, Baguette tradicional,
  Pastel de tres leches, Pan de muerto y Croissant de mantequilla, con precios e
  imágenes reutilizados de la demo.
- 1 promoción porcentual ficticia de 50 % en la concha, vigente por 30 días.
- 4 materias primas: harina, mantequilla, levadura y azúcar, con movimientos
  iniciales de entrada.
- 1 sucursal: `Sucursal Demo`, lunes a sábado 08:00–20:00 y domingo cerrado.
- 3 configuraciones: negocio, pagos y contacto. La instrucción de transferencia
  incluye la advertencia de que es una simulación y no se debe transferir dinero
  real.

El seed solo corre con `NODE_ENV=development`. Al repetirse, vuelve a dejar los
productos demo con stock 20; es un comportamiento intencional para desarrollo.

## Comandos de Compose

```powershell
docker compose build
docker compose up -d db --wait
docker compose run --rm backend npm run db:migrate
docker compose run --rm backend npm run db:seed
docker compose up -d backend
```

Comprobación de salud desde el contenedor:

```powershell
docker compose exec backend node -e "fetch('http://127.0.0.1:3000/health').then(async r => { console.log(r.status, await r.text()); if (!r.ok) process.exit(1); })"
```

Pruebas:

```powershell
docker compose exec backend npm test
```

Apagar:

```powershell
docker compose down
```

`docker compose down -v` también elimina el volumen y es destructivo; solo debe
usarse en desarrollo.

## Verificaciones ejecutadas

Entorno:

- Docker Engine `29.9.3`.
- Docker Compose `v5.7.0`.
- Node dentro del contenedor `v26.14.0`.
- npm dentro del contenedor `11.21.3`.
- Imagen `postgres:16-alpine`.

Migraciones:

- Se aplicaron `1796342400000_initial-schema` y
  `1796342401000_session-table`.
- Una segunda ejecución respondió `No migrations to run!`, por lo que son
  repetibles.
- Se ejecutó `npm run db:migrate:down` sobre `1796342401000_session-table` y
  después `npm run db:migrate` para recrearla; ambas operaciones terminaron sin
  errores y las pruebas volvieron a pasar.

Seed:

- Primera ejecución: 5 roles, 5 cuentas, 4 categorías, 5 productos, 4 materias
  primas, Sucursal Demo y 3 configuraciones.
- Segunda ejecución: mismo resultado sin errores de unicidad.

Pruebas (`docker compose run --rm backend npm test`):

```text
✔ PostgreSQL conecta y el seed contiene roles, catálogo y sucursal
✔ Crea un pedido, detalle, pago e historial en una transacción reversible
ℹ tests 2
ℹ pass 2
ℹ fail 0
```

La prueba transaccional inserta un pedido de recogida, su detalle con snapshot,
un pago pendiente y el primer registro de historial; verifica las lecturas y
hace `ROLLBACK`, comprobando después que el pedido no quedó persistido.

Salud del backend:

```text
200 {"status":"ok","environment":"development","timezone":"America/Mexico_City","database":{"name":"panaderia_dev","user":"panaderia_dev","serverTime":"..."}}
```

Conteos reales en PostgreSQL:

```text
 roles | users | categories | products | promotions | branches | ingredients | settings
-------+-------+------------+----------+------------+----------+-------------+----------
     5 |     5 |          4 |        5 |          1 |        1 |           4 |        3
```

`docker compose ps` mostró ambos servicios `healthy`. Los puertos `3000` y `5432`
figuran solo como internos/exposed dentro de la red; no hay `ports:` publicados
al host.

## Menú interactivo

Se añadió `panaderia.cmd`, que abre `scripts/panaderia.ps1` con un menú para:

1. Instalación completa en una PC nueva.
2. Iniciar el entorno.
3. Detener el entorno conservando datos.
4. Reconstruir y reiniciar el backend.
5. Aplicar migraciones.
6. Sembrar o restaurar datos demo.
7. Ejecutar pruebas.
8. Ver estado y salud.
9. Ver logs.
10. Reinstalación limpia con borrado del volumen.
0. Salir.

También admite acciones directas como
`.\panaderia.cmd -Action full -Yes`, `-Action start`, `-Action status`,
`-Action test` o `-Action health`. Se verificó la ejecución completa
automatizada con `-Action full -Yes`: construyó la imagen, aplicó migraciones
sin pendientes, sembró los datos, levantó el backend, obtuvo `/health` 200 y
pasó las 2 pruebas.

## Pendientes

- Nginx y la entrada única `http://localhost:8080` corresponden a la sesión 08,
  conforme al README de la sesión 02.
- Las rutas de catálogo, autenticación, carrito, checkout, operación y
  administración quedan para las sesiones 03 a 08.
- Las reglas de negocio de aceptación, descuento de stock, validación de pagos y
  transiciones de estado se implementarán en sus sesiones; el esquema ya las
  soporta.
- No se implementaron cancelaciones, reembolsos, impuestos, envío, recuperación
  por correo ni pagos en línea.
- El seed reinicia el stock demo al ejecutarse de nuevo; no debe usarse como
  mecanismo de producción.
