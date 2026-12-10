# Panadería Dulces Delicias

Aplicación web de la panadería: Node.js 26, Express 5, EJS 3, PostgreSQL 16,
`pg` y migraciones con `node-pg-migrate`. No usa ORM. Nginx 1.30 es el único
punto de entrada público y el resto de servicios queda en la red interna de
Docker Compose.

La sesión 03 incorporó el acceso real, el registro de clientes, el cierre de
sesión y la gestión de cuentas del personal en `/admin/personal`. La sesión 04
agregó el catálogo público, las categorías, las promociones, el detalle de
producto y el carrito de sesión en `/catalogo`, `/categorias`,
`/promociones`, `/producto/:id` y `/carrito`. La sesión 05 agregó el checkout
para invitados y clientes, la creación transaccional del pedido, la confirmación
y el ticket imprimible en `/checkout/acceso`, `/checkout/contacto`,
`/checkout/pago`, `/checkout/confirmacion/:folio` y `/ticket/:folio`. También se
añadió la consulta pública de pedidos de invitado en `/consultar-pedido`, que
requiere folio y token. La sesión 06 agregó la operación interna de pedidos en
`/admin/pedidos`: consulta de
pedidos activos, validación manual de pagos, asignación de repartidor,
transiciones de preparación/entrega, descuento transaccional de stock al aceptar
e historial de cambios. La sesión 07 agregó la administración del catálogo y del
inventario de materias primas en `/admin/productos`, `/admin/categorias`,
`/admin/precios`, `/admin/promociones` y `/admin/inventario`. La sesión 08 cerró
la integración con el dashboard administrativo en `/admin`, la navegación entre
módulos y el despliegue local con Nginx en `http://localhost:8080`.

## Requisitos

- Docker Engine con Docker Compose.
- Puerto `8080` libre en el host para Nginx.
- No hace falta instalar Node.js en el host para levantar el entorno; la imagen
  `node:26-alpine` incluye el runtime. Las imágenes usadas son
  `node:26-alpine`, `postgres:16-alpine` y `nginx:1.30-alpine`.

## Menú interactivo (Windows)

La forma más sencilla es abrir `panaderia.cmd` con doble clic. También se puede
ejecutar desde PowerShell:

```powershell
.\scripts\panaderia.ps1
```

El menú permite:

1. Instalación completa en una PC nueva.
2. Iniciar el entorno existente.
3. Detener el entorno conservando datos.
4. Reconstruir y reiniciar la aplicación.
5. Aplicar migraciones.
6. Sembrar o restaurar los datos demo.
7. Ejecutar las pruebas.
8. Ver estado y salud en `http://localhost:8080`.
9. Ver logs.
10. Reinstalación limpia, con confirmación y borrado del volumen.
0. Salir.

También acepta acciones directas para automatización:

```powershell
.\panaderia.cmd -Action full
.\panaderia.cmd -Action start
.\panaderia.cmd -Action status
.\panaderia.cmd -Action test
.\panaderia.cmd -Action migrate
.\panaderia.cmd -Action seed -Yes
.\panaderia.cmd -Action reset -Yes
```

`-Yes` evita las preguntas de confirmación. Úsalo solo cuando sepas qué acción
estás ejecutando; `reset` y `seed` modifican datos locales.

## Inicio rápido

Desde la raíz del repositorio:

```powershell
docker compose up --build
```

La primera ejecución construye la imagen del backend, descarga PostgreSQL y
Nginx, aplica las migraciones y siembra los datos demo solo si la base está
vacía. Los healthchecks de `db`, `backend` y `nginx` permiten comprobar el estado
con `docker compose ps`. Cuando Nginx esté disponible, abre:

**http://localhost:8080**

También se puede iniciar en segundo plano y esperar a los healthchecks:

```powershell
docker compose up -d --build --wait
docker compose ps
```

Servicios y puertos:

| Servicio | Imagen | Puerto publicado | Uso |
|---|---|---|---|
| `nginx` | `nginx:1.30-alpine` | `8080:80` | Único punto de entrada público |
| `backend` | `node:26-alpine` | Ninguno (`expose: 3000`) | Aplicación Express |
| `db` | `postgres:16-alpine` | Ninguno | PostgreSQL interno con volumen `pgdata` |
| `migrate` | `node:26-alpine` | Ninguno | Migraciones y seed inicial; termina antes de arrancar el backend |

Comprobar la salud desde el host:

```powershell
Invoke-WebRequest http://localhost:8080/health -UseBasicParsing
```

Ver logs:

```powershell
docker compose logs -f
docker compose logs -f backend nginx
```

Detener el entorno sin borrar datos:

```powershell
docker compose down
```

Borrar también el volumen local (destructivo, solo desarrollo):

```powershell
docker compose down -v
```

Después de cambiar código, reconstruir y reiniciar:

```powershell
docker compose up -d --build --wait
```

Ejecutar las pruebas:

```powershell
docker compose run --rm backend npm test
```

## Comandos de base de datos

```powershell
docker compose exec backend npm run db:migrate
docker compose exec backend npm run db:seed
docker compose exec backend npm run db:migrate:down
```

El seed solo se ejecuta con `NODE_ENV=development`. Las contraseñas demo se
hashean con `bcryptjs`; nunca se guardan en texto plano.

## Cuentas locales

| Correo | Rol | Contraseña |
|---|---|---|
| `admin@panaderia.local` | administrador | `panaderia_dev_only` |
| `empleado@panaderia.local` | empleado | `panaderia_dev_only` |
| `cocina@panaderia.local` | cocina | `panaderia_dev_only` |
| `repartidor@panaderia.local` | repartidor | `panaderia_dev_only` |
| `cliente@panaderia.local` | cliente | `panaderia_dev_only` |

Estos datos son ficticios y exclusivos de desarrollo. Configura valores reales
solo mediante variables de entorno.

## Acceso y gestión de personal

Rutas disponibles en esta etapa:

| Método | Ruta | Acceso |
|---|---|---|
| GET/POST | `/iniciar-sesion` | Público |
| POST | `/cerrar-sesion` | Sesión autenticada |
| GET/POST | `/crear-cuenta` | Público |
| GET | `/mi-perfil` | Cliente autenticado |
| GET | `/admin` | Administrador (dashboard) |
| GET/POST | `/admin/personal` | Administrador |
| POST | `/admin/personal/:id` | Administrador |
| POST | `/admin/personal/:id/estado` | Administrador |

- Las contraseñas se guardan con `bcryptjs` (costo 12); nunca se muestran ni se
  escriben en logs.
- La sesión se guarda en PostgreSQL con `express-session` y
  `connect-pg-simple`. Dura 8 horas autenticada y hasta 7 días como
  invitado/carrito. Al iniciar sesión se regenera el identificador y se conserva
  el carrito de la sesión.
- El backend comprueba el rol en cada operación. Ocultar un botón no es
  autorización suficiente.
- El registro de cliente normaliza correo y teléfono, exige correo único y
  contraseña de al menos 8 caracteres.
- La gestión de personal permite listar, buscar, filtrar, crear, editar y
  desactivar cuentas. No se borran físicamente para conservar historial. Un
  administrador no puede desactivar su propia cuenta ni dejar el sistema sin
  administradores activos.

Pruebas de esta etapa:

```powershell
docker compose run --rm backend npm test
```

## Catálogo y carrito

La sesión 04 incorporó las pantallas públicas de catálogo, categorías,
promociones, detalle de producto y carrito. Todas se renderizan con EJS y
consultan PostgreSQL mediante Models, Services y Controllers.

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| GET | `/catalogo` | Público | Productos activos, filtro `?categoria=` y búsqueda `?q=` |
| GET | `/categorias` | Público | Categorías activas y productos por categoría |
| GET | `/promociones` | Público | Promociones porcentuales vigentes |
| GET | `/producto/:id` | Público | Detalle con precio final y existencias reales |
| GET | `/carrito` | Público | Carrito de la sesión con totales |
| POST | `/carrito/items` | Público | Agrega un producto (`productId`, `quantity`) |
| POST | `/carrito/items/:productId` | Público | Cambia la cantidad |
| POST | `/carrito/items/:productId/eliminar` | Público | Quita el producto |

Reglas aplicadas:

- El precio final usa el mayor descuento válido entre el producto y sus
  promociones vigentes, sin acumular, y se redondea a dos decimales.
- Un producto agotado se muestra como agotado, no tiene botón de compra y el
  backend rechaza cualquier intento de agregarlo.
- El carrito vive en `req.session.cart` dentro de la tabla `session` de
  PostgreSQL y se conserva hasta por 7 días. Al consultarlo se vuelve a
  comprobar el stock: las cantidades se ajustan o el producto se marca agotado.
- Los productos inactivos o eliminados se retiran del carrito al consultarlo.
- El checkout completo se incorporó en la sesión 05.

Pruebas de esta etapa:

```powershell
docker compose build backend
docker compose run --rm backend npm test
```

## Operación de pedidos

La sesión 06 incorporó el panel interno para que el personal consulte los pedidos
que requieren atención y avance su preparación y entrega. Las pantallas EJS usan
`/admin/pedidos` y respetan los permisos del rol en el backend.

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| GET | `/admin/pedidos` | Personal | Pedidos activos, búsqueda, tipo de entrega, pestañas por estado y paginación |
| GET | `/admin/pedidos/:folio` | Personal | Detalle del pedido, pago, reparto, acciones e historial |
| POST | `/admin/pedidos/:folio/estado` | Personal | Transición de estado permitida para el rol |
| POST | `/admin/pedidos/:folio/pago/validar` | Empleado / administrador | Validación manual del pago |
| POST | `/admin/pedidos/:folio/pago/rechazar` | Empleado / administrador | Rechazo manual del pago |
| POST | `/admin/pedidos/:folio/repartidor` | Empleado / administrador | Asignación o reasignación de repartidor |

Flujo de estados:

- `Recibido` → `En preparación`.
- Domicilio: `En preparación` → `Listo para despacho` → `En camino` → `Entregado`.
- Recogida: `En preparación` → `Listo para recoger` → `Entregado`.

Reglas aplicadas:

- Cocina puede aceptar y avanzar la preparación; no valida pagos, no asigna
  repartidores y no entrega pedidos.
- Empleado y administrador gestionan las transiciones, validan o rechazan pagos
  y asignan repartidores.
- Repartidor solo consulta y actualiza las entregas asignadas a su cuenta. No
  puede aceptar pedidos ni reasignarse entregas.
- La transferencia debe estar validada antes de iniciar la preparación. La
  terminal física puede quedar pendiente al aceptar, pero cualquier pedido exige
  pago validado antes de marcarse `Entregado`.
- Al aceptar el pedido se bloquean las filas de producto y se descuenta el stock
  vendible en la misma transacción. Si no alcanza, la transición se revierte.
- Cada transición, validación/rechazo de pago y asignación de repartidor queda en
  `order_status_history` con el usuario que la realizó.
- No hay cancelaciones ni reembolsos. Un pago rechazado bloquea el avance del
  pedido y queda registrado para revisión.
- Un repartidor debe estar asignado antes de marcar un pedido a domicilio como
  `En camino`.

Pruebas de esta etapa:

```powershell
docker compose build backend
docker compose run --rm backend npm test
```

## Administración de catálogo e inventario

La sesión 07 incorporó las pantallas internas para que solo el rol
`administrador` gestione productos, categorías, precios, promociones y materias
primas. El catálogo público sigue siendo la vista de consulta y refleja los
cambios de existencia y estado.

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| GET | `/admin/productos` | Administrador | Lista con búsqueda, categoría, estado, existencias, precio final y paginación |
| POST | `/admin/productos` | Administrador | Crea un producto con SKU único y datos validados |
| POST | `/admin/productos/:id` | Administrador | Edita nombre, categoría, precio, descuento, existencias y mínimo |
| POST | `/admin/productos/:id/estado` | Administrador | Activa o desactiva el producto sin borrar historial |
| GET | `/admin/categorias` | Administrador | Lista con búsqueda, estado y conteo de productos |
| POST | `/admin/categorias` | Administrador | Crea una categoría con nombre único |
| POST | `/admin/categorias/:id` | Administrador | Edita nombre y descripción |
| POST | `/admin/categorias/:id/estado` | Administrador | Activa o desactiva la categoría |
| GET | `/admin/precios` | Administrador | Lista de precios y resumen de promociones registradas |
| POST | `/admin/precios/:id` | Administrador | Actualiza precio base y descuento propio |
| GET | `/admin/promociones` | Administrador | Lista con búsqueda, estado, objetivo y vigencia |
| POST | `/admin/promociones` | Administrador | Crea una promoción por producto o categoría |
| POST | `/admin/promociones/:id` | Administrador | Edita nombre, descuento, objetivo y fechas |
| POST | `/admin/promociones/:id/estado` | Administrador | Activa o pausa la promoción |
| GET | `/admin/inventario` | Administrador | Materias primas, alertas, movimientos recientes y resumen |
| POST | `/admin/inventario` | Administrador | Crea una materia prima con cantidad inicial y mínimo |
| POST | `/admin/inventario/:id` | Administrador | Edita nombre, unidad y mínimo |
| POST | `/admin/inventario/:id/estado` | Administrador | Activa o desactiva la materia prima |
| POST | `/admin/inventario/movimientos` | Administrador | Registra entrada, salida, merma o ajuste con auditoría |

Reglas aplicadas:

- Solo `administrador` accede a estas rutas; el resto recibe `403` y un invitado
  se redirige a `/iniciar-sesion` con `returnTo`.
- El SKU y el nombre de categoría son únicos. El precio base debe ser mayor o
  igual a cero, el descuento de producto o promoción debe estar entre 0 y 100 %,
  y las existencias son enteros no negativos.
- Productos y categorías se desactivan, no se eliminan. Desactivar una categoría
  oculta sus productos del catálogo público.
- La disponibilidad pública depende del estado del producto, del estado de su
  categoría y de `stock > 0`. Un producto sin existencias se muestra como
  `AGOTADO` y no se puede agregar al carrito.
- El precio final aplica el mayor descuento válido entre el descuento propio y la
  mejor promoción vigente, sin acumular, y redondea a dos decimales.
- Las promociones tienen exactamente un objetivo (producto o categoría) y una
  fecha de fin posterior a la de inicio.
- Las materias primas tienen cantidad, unidad y mínimo configurables. Los
  movimientos `entrada`, `salida`, `merma` y `ajuste` se guardan en
  `inventory_movements` con cantidades anterior y resultante, motivo, usuario y
  fecha; las salidas no pueden superar la existencia.
- El inventario de materias primas es independiente del stock de productos
  vendibles: no se derivan recetas ni se mezclan ambas existencias.
- No se agregaron cancelaciones, reembolsos, impuestos, envíos ni pagos en línea.

Pruebas de esta etapa:

```powershell
docker compose build backend
docker compose run --rm backend npm test
```

## Dashboard administrativo

La sesión 08 conectó el dashboard con datos reales de PostgreSQL. Solo el rol
`administrador` puede consultarlo; los demás roles reciben `403` y un invitado
se redirige a `/iniciar-sesion` con `returnTo`.

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| GET | `/admin` | Administrador | Ventas, ingresos, unidades, productos más vendidos y actividad por hora del periodo seleccionado |
| GET | `/admin?periodo=dia` | Administrador | Periodo actual (por defecto) |
| GET | `/admin?periodo=semana` | Administrador | Semana actual |
| GET | `/admin?periodo=mes` | Administrador | Mes actual |

Definiciones aplicadas:

- **Ventas**: número de pedidos con estado `entregado`.
- **Ingresos**: suma de `payments.amount` con estado `validated` de esos pedidos
  entregados.
- **Unidades vendidas**: suma de `order_items.quantity` de los pedidos
  entregados.
- **Productos más vendidos**: cantidades de `order_items` agrupadas por el
  nombre guardado en el pedido, ordenadas de mayor a menor (máximo 5).
- **Hora de mayor actividad**: pedidos entregados agrupados por la hora local de
  `orders.created_at`; se muestra el rango con más pedidos.
- Los periodos se calculan con `date_trunc` en `America/Mexico_City` y usan
  `created_at` del pedido como referencia para ventas, unidades, productos y
  horarios. El fin del rango es exclusivo.
- Si no hay pedidos entregados se muestran estados vacíos, no cifras fijas. Si
  una consulta falla, esa sección se marca como no disponible y se puede
  reintentar sin romper el resto del dashboard.
- Auditoría y cierre de caja quedan fuera de esta versión, igual que los reportes
  adicionales, los proveedores externos y los pagos en línea.

Pruebas de esta etapa:

```powershell
docker compose run --rm backend npm test
```

## Despliegue local con Nginx

- `nginx` es el único servicio con puerto publicado (`8080:80`). El backend solo
  usa `expose: 3000` y PostgreSQL no publica puertos.
- `db` guarda los datos en el volumen `pgdata`; `docker compose down` conserva el
  volumen y `docker compose down -v` lo borra.
- El servicio `migrate` aplica las migraciones y ejecuta el seed solo cuando la
  base está vacía. El backend arranca después de que `migrate` termina
  correctamente.
- `db`, `backend` y `nginx` tienen healthchecks. `nginx` espera a que el backend
  esté sano antes de arrancar.
- Los valores por defecto de Compose son ficticios y solo para desarrollo:
  `panaderia_dev`, `panaderia_dev_only`, `local_dev_session_secret` y las cuentas
  demo. Cámbialos por variables de entorno antes de cualquier uso real.
- `.env` está ignorado por Git y no debe contener valores reales.

## Origen, CSRF y páginas de prototipo

- La aplicación que sirve Docker es la de Express/EJS y se abre siempre en
  `http://localhost:8080`. Los archivos `*.html` de la raíz son prototipos
  estáticos y no los publica Express ni Nginx; abrirlos directamente con
  `file://` no inicia sesión, no crea cuentas ni usa el carrito real.
- Nginx conserva el `Host` original (`$http_host`) y no reescribe `Origin`.
  Las solicitudes de un origen externo se rechazan aunque incluyan un token.
- Los navegadores envían `Origin: null` cuando la página se cargó desde
  `file:`, `data:`, `blob:` o un contexto aislado. Esas solicitudes solo se
  aceptan si traen un token CSRF válido de la misma sesión; `Origin: null` por
  sí solo nunca se autoriza.
- Todas las operaciones `POST` exigen el token CSRF de la sesión. Los
  formularios EJS lo incluyen como `_csrf`; los clientes HTTP pueden enviarlo
  en la cabecera `X-CSRF-Token`.

## Estructura

```text
src/
  app.js                 bootstrap de Express
  server.js              arranque HTTP
  config/                entorno, pool pg y sesión PostgreSQL
  controllers/           controladores
  middlewares/           sesión, roles, flash, origen y errores
  models/                consultas parametrizadas con pg
  routes/                rutas
  services/              reglas de negocio y transacciones
  utils/                 normalización, errores, permisos y sesión
  validators/            reglas de express-validator
migrations/              esquema versionado
seeds/dev.js             datos locales ficticios
scripts/                 migración, seed condicional y menú de Windows
tests/                   pruebas con node:test
views/                   plantillas EJS
public/                  archivos estáticos
nginx/                   configuración de Nginx
docker-compose.yml       servicios db, migrate, backend y nginx
Dockerfile               imagen node:26-alpine del backend
```

## Variables de entorno

Copia `.env.example` como `.env` solo si ejecutas scripts fuera de Compose.
Docker Compose ya inyecta los valores locales ficticios. No uses los valores de
ejemplo en producción.
