# Panadería Dulces Delicias — Backend

Base del backend de la panadería: Node.js 26, Express 5, EJS 3, PostgreSQL 16,
`pg` y migraciones con `node-pg-migrate`. No usa ORM.

Las páginas HTML de la raíz siguen siendo la demo estática de la sesión 01. La
migración del resto de pantallas a EJS ocurre en las sesiones siguientes. La
sesión 03 incorporó el acceso real, el registro de clientes, el cierre de sesión
y la gestión de cuentas del personal en `/admin/personal`. La sesión 04 agregó el
catálogo público, las categorías, las promociones, el detalle de producto y el
carrito de sesión en `/catalogo`, `/categorias`, `/promociones`, `/producto/:id`
y `/carrito`. La sesión 05 agregó el checkout para invitados y clientes, la
creación transaccional del pedido, la confirmación y el ticket imprimible en
`/checkout/acceso`, `/checkout/contacto`, `/checkout/pago`,
`/checkout/confirmacion/:folio` y `/ticket/:folio`.

## Requisitos

- Docker Engine con Docker Compose.
- No hace falta instalar Node.js en el host para levantar el entorno; la imagen
  `node:26-alpine` incluye el runtime.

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
4. Reconstruir y reiniciar el backend.
5. Aplicar migraciones.
6. Sembrar o restaurar los datos demo.
7. Ejecutar las pruebas.
8. Ver estado y salud.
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

## Levantar el entorno local manualmente

```powershell
docker compose build
docker compose up -d db
docker compose run --rm backend sh -c "npm run db:migrate && npm run db:seed"
docker compose up -d backend
```

El backend y PostgreSQL quedan en la red interna de Compose. En esta sesión no
se publica ningún puerto al host; la sesión 08 añadirá Nginx como única entrada
en `http://localhost:8080`.

Comprobar el estado desde el contenedor:

```powershell
docker compose exec backend node -e "fetch('http://127.0.0.1:3000/health').then(async r => { console.log(r.status, await r.text()); if (!r.ok) process.exit(1); })"
```

Ejecutar las pruebas:

```powershell
docker compose exec backend npm test
```

Detener el entorno sin borrar datos:

```powershell
docker compose down
```

Borrar también el volumen local (destructivo, solo desarrollo):

```powershell
docker compose down -v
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
- El checkout continúa pendiente para la sesión 05.

Pruebas de esta etapa:

```powershell
docker compose build backend
docker compose run --rm backend npm test
```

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
tests/                   pruebas con node:test
views/                   plantillas EJS
public/                  archivos estáticos
```

## Variables de entorno

Copia `.env.example` como `.env` solo si ejecutas scripts fuera de Compose.
Docker Compose ya inyecta los valores locales ficticios. No uses los valores de
ejemplo en producción.
