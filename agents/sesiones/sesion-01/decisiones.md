# Decisiones y contratos — Sesión 01

Documento de trabajo de la sesión 01. Fija el estado real del repositorio, las diferencias con el stack acordado y los contratos que usarán las sesiones 02 a 08. No crea migraciones, no instala dependencias y no reemplaza las páginas HTML.

## 1. Resumen ejecutivo

- El repositorio es una **demo estática**: 23 páginas HTML, `app.js` con JavaScript nativo, Tailwind por CDN y `localStorage`. No existe backend, `package.json`, `package-lock.json`, Docker, Nginx, PostgreSQL, EJS ni migraciones.
- La demo sí permite recorrer catálogo, carrito, checkout, confirmación, ticket, perfil y panel administrativo, pero **todo ocurre en el navegador** y con datos ficticios.
- El stack acordado (Node.js 26 LTS, Express 5, EJS 3, Bootstrap 5.3, PostgreSQL 16, `pg` 8, Docker Compose y Nginx 1.30) no está implementado todavía.
- La sesión 01 deja definidos: arquitectura MVC, estructura de carpetas, roles, rutas, contratos de servicios, reglas de validación, modelo físico, configuración local y mapeo de pantallas.
- **La sesión 02 puede comenzar sin bloqueos de decisión**: debe crear la base del backend, las migraciones, el seed y el entorno Docker con los contratos de este documento.

## 2. Lo que ya funciona en la demo

| Área | Qué hace hoy | Dónde | Persistencia |
|---|---|---|---|
| Catálogo público | Lista productos, filtra por categoría, muestra agotados y botón de carrito | `tienda-catalogo.html`, `tienda-categorias.html`, `app.js` | `localStorage` |
| Detalle de producto | Cambia nombre, precio e imagen según `?id=`; permite agregar al carrito | `tienda-producto-detalle.html`, `app.js` | `localStorage` |
| Promociones | Muestra la promoción 2x1 de concha si el producto está visible y con stock | `tienda-promociones.html`, `app.js` | Arreglo fijo en `app.js` |
| Carrito | Agrega, cambia cantidades, elimina y calcula total | `checkout-carrito.html`, `app.js` | `localStorage` |
| Checkout | Captura contacto/entrega, elige pago y genera un pedido local | `checkout-acceso.html`, `checkout-contacto-entrega.html`, `checkout-pago.html` | `localStorage` |
| Pedido y ticket | Muestra confirmación, folio local, resumen y ticket imprimible | `checkout-confirmacion.html`, `checkout-ticket.html`, `app.js` | `localStorage` |
| Perfil | Filtra pedidos por correo y deriva direcciones de pedidos | `cliente-perfil.html`, `app.js` | `localStorage` |
| Login demo | Un administrador y un cliente fijos, sin contraseña hasheada | `iniciar-sesion.html`, `checkout-acceso.html`, `app.js` | `localStorage` |
| Panel administrativo | Dashboard, catálogo, precios, inventario, pedidos, personal y sucursales con datos estáticos | `admin-*.html` | Mayormente HTML fijo; catálogo y precios usan `localStorage` |

### Limitaciones reales de la demo

- No hay autenticación segura: las credenciales están escritas en `app.js` y la sesión es una cadena en `localStorage`.
- No hay base de datos: productos, pedidos y usuarios viven en el navegador de cada visitante.
- No hay validación de servidor, control de stock transaccional, permisos por rol ni historial de estados.
- El pago es simulado con PayPal, efectivo y CLABE; no existen transferencias ni terminal física reales.
- El envío se cobra a `$35.00`, aunque las reglas acordadas prohíben costo de envío e impuestos.
- El registro de clientes está deshabilitado (`cliente-crear-cuenta.html` no incluye `app.js`).
- Varias pantallas administrativas son maquetas: dashboard con cifras fijas, pedidos de ejemplo, personal y sucursales sin CRUD real.
- Hay inconsistencias de datos entre páginas: el detalle muestra `$15.30` con precio anterior `$18.00`, el resumen de acceso suma `$355.00` y el ticket muestra `$390.00` con envío.

## 3. Requisitos acordados que se aplicarán

Estos defaults vienen de `agents/README.md` y de los agentes; no requieren aprobación adicional.

- **Roles:** cliente registrado consulta y gestiona sus pedidos; invitado compra y consulta su ticket; empleado gestiona pedidos y valida pagos; cocina avanza preparación; repartidor consulta y actualiza sus entregas; administrador/dueño tiene acceso total.
- **Cuenta:** nombre, correo único normalizado, teléfono y contraseña de mínimo 8 caracteres. Registro para clientes. Recuperación por correo fuera de alcance.
- **Carrito:** en sesión PostgreSQL durante 7 días; al iniciar sesión se conserva el carrito.
- **Pedidos:** `Recibido` → `En preparación`; domicilio `Listo para despacho` → `En camino` → `Entregado`; recogida `Listo para recoger` → `Entregado`. Cada cambio deja historial.
- **Pagos:** transferencia/depósito pendiente hasta validación manual; terminal física registrada y validada por personal. Sin pasarelas, tarjetas en línea ni almacenamiento de datos de tarjeta. Terminal solo para recogida. Transferencia debe validarse antes de preparar; terminal debe validarse antes de entregar.
- **Precios:** descuento porcentual 0–100 %, sin acumulación, se usa la promoción válida de mayor descuento y se redondea a dos decimales. El detalle del pedido conserva nombre y precio del momento de compra.
- **Inventario:** stock vendible entero, descontado transaccionalmente al aceptar el pedido. Materias primas con cantidad, unidad y mínimo, separadas del stock vendible.
- **Checkout:** nombre, correo y teléfono; domicilio requiere dirección; recogida requiere sucursal y horario. Sin impuestos ni envío.
- **Moneda y reportes:** `es-MX`, `MXN`, zona `America/Mexico_City`; filtros día, semana y mes. Ventas/unidades de pedidos entregados; ingresos de pagos validados de pedidos entregados; hora pico por hora de creación.
- **Ejecución local:** Docker Compose con Nginx, Express y PostgreSQL; URL `http://localhost:8080`; PostgreSQL sin puerto publicado.
- **Cuentas locales:** `admin@panaderia.local`, `empleado@panaderia.local`, `cocina@panaderia.local`, `repartidor@panaderia.local`, `cliente@panaderia.local`, todas con `panaderia_dev_only`, hasheadas y solo en desarrollo.
- **Sucursal de prueba:** `Sucursal Demo`, dirección ficticia, lunes–sábado 08:00–20:00, domingo cerrado.
- **Productos de ejemplo:** stock 20 y mínimo 5; reutilizar nombres y precios del HTML existente.
- **Transferencia:** instrucciones ficticias que adviertan que no se debe transferir dinero real.

## 4. Lo que falta implementar

| Módulo | Falta | Sesión |
|---|---|---|
| Base del backend | `package.json`, `package-lock.json`, dependencias, Express, EJS, configuración, Docker, Nginx | 02 |
| Base de datos | Migraciones, tablas, restricciones, índices, seed y conexión `pg` | 02 |
| Sesiones | `express-session` + `connect-pg-simple`, cookie de 7 días y carrito en sesión | 02–04 |
| Acceso y roles | Registro, login real, logout, hash `bcryptjs`, middleware de rol y protección de rutas | 03 |
| Catálogo y carrito | Vistas EJS, consultas a PostgreSQL, filtros, stock y carrito de sesión | 04 |
| Checkout y pedidos | Validación, folio, token de invitado, creación transaccional, snapshot y ticket | 05 |
| Preparación y entrega | Transiciones de estado, historial, asignación de repartidor y validación de pagos | 06 |
| Administración | CRUD de productos, categorías, precios, promociones, inventario, personal y sucursales | 07 |
| Dashboard y QA | Reportes reales, navegación, pruebas de flujo y guía de ejecución | 08 |

## 5. Stack acordado frente al repositorio

| Tema | Acordado | Repositorio actual | Acción |
|---|---|---|---|
| Runtime | Node.js 26 LTS | No hay servidor Node | Crear en sesión 02 |
| Framework | Express 5.x | No existe | Crear en sesión 02 |
| Vistas | EJS 3.x | HTML estático | Convertir por pantalla en sesiones 03–07 |
| CSS | Bootstrap 5.3 | Tailwind por CDN en las 23 páginas | Conservar Tailwind en pantallas existentes; usar Bootstrap en componentes nuevos o modificados |
| Base de datos | PostgreSQL 16 + `pg` 8 | `localStorage` | Migrar en sesión 02 |
| Migraciones | `node-pg-migrate` | Ninguna | Crear en sesión 02 |
| Sesiones | `express-session` + `connect-pg-simple` | Claves de `localStorage` | Implementar en sesión 02–03 |
| Contraseñas | `bcryptjs` | Texto plano en `app.js` | Implementar en sesión 03 |
| Seguridad | `helmet`, `express-rate-limit`, `express-validator` | Ninguna | Implementar en sesión 02–03 |
| Configuración | `dotenv` | Valores fijos en `app.js` | Implementar en sesión 02 |
| Contenedores | Docker Compose, Nginx 1.30, `node:26-alpine`, `postgres:16-alpine` | Ninguno | Crear en sesión 02 |
| Lockfile | Conservar `package-lock.json` | No existe | Crear y versionar en sesión 02 |
| ORM | Ninguno; `pg` directo | No aplica | Mantener |

### Versiones disponibles en el equipo de trabajo

Se comprobó el entorno local sin instalar nada:

- Node.js `v26.13.1`
- npm `11.20.0`
- Docker `29.9.3`
- Python `3.13.7` (solo para utilidades locales; no forma parte de la aplicación)
- Git `2.54.0`

No se usó Node para ejecutar `app.js`; la demo se abre directamente en el navegador.

### Diferencias que no bloquean la sesión 02

- No existe `package-lock.json`; se creará con las dependencias acordadas y se versionará.
- Tailwind por CDN seguirá presente mientras se migran las pantallas; no se migrará todo el sitio solo por cambiar de framework.
- Las imágenes de producto son URLs de Unsplash; se guardarán como `image_url` y no se implementará carga de archivos en la primera versión.
- Los scripts inline de checkout (`toggleEntrega`, `togglePago`) se moverán a `public/js/` al convertir esas vistas a EJS.

## 6. Arquitectura MVC y estructura de carpetas

Se usará MVC con capa de servicios, sin ORM. Los Models concentran SQL con `pg`; los Services aplican reglas; los Controllers orquestan; las Views solo presentan.

```text
/
├─ app.js                         # demo actual; se conserva hasta terminar la migración
├─ *.html                         # demo actual; se conserva hasta migrar cada vista
├─ package.json
├─ package-lock.json
├─ .env.example
├─ Dockerfile
├─ docker-compose.yml
├─ nginx/
│  └─ default.conf
├─ migrations/
├─ seeds/
│  └─ dev.js
├─ src/
│  ├─ app.js                      # bootstrap de Express
│  ├─ server.js                   # arranque HTTP
│  ├─ config/
│  │  ├─ env.js
│  │  ├─ db.js
│  │  └─ session.js
│  ├─ routes/
│  │  ├─ public.js
│  │  ├─ auth.js
│  │  ├─ checkout.js
│  │  ├─ account.js
│  │  ├─ operations.js
│  │  └─ admin.js
│  ├─ controllers/
│  ├─ services/
│  ├─ models/
│  ├─ middlewares/
│  │  ├─ auth.js
│  │  ├─ roles.js
│  │  ├─ flash.js
│  │  ├─ csrf-origin.js
│  │  └─ errors.js
│  ├─ validators/
│  └─ utils/
│     ├─ money.js
│     ├─ dates.js
│     └─ folio.js
├─ views/
│  ├─ layouts/
│  ├─ partials/
│  ├─ public/
│  ├─ auth/
│  ├─ account/
│  ├─ checkout/
│  ├─ admin/
│  ├─ operations/
│  └─ errors/
├─ public/
│  ├─ css/
│  ├─ js/
│  └─ img/
└─ tests/
```

### Responsabilidades

| Capa | Responsabilidad | Regla |
|---|---|---|
| Models | Consultas parametrizadas a PostgreSQL con `pg` | No contienen reglas de negocio ni HTML |
| Services | Reglas de negocio, transacciones y coordinación de varios Models | Una operación pública por flujo |
| Controllers | Leer `req`, llamar Services, elegir vista o redirección | No escriben SQL ni duplican reglas |
| Views | EJS, formularios, estados de carga/vacío/error | No consultan PostgreSQL ni calculan precios |
| Routes | Método + URL + middleware + Controller | Sin lógica de negocio |
| Middlewares | Sesión, autenticación, roles, flash, errores, origen | Respuestas consistentes |
| Validators | Normalización y reglas con `express-validator` | Una sola fuente de verdad por campo |
| Config | Variables de entorno, pool `pg`, sesión | Nunca exponer secretos al navegador |

### Decisiones de implementación

- **Sin API JSON pública en la primera versión.** Las pantallas serán EJS con formularios `POST` y redirecciones. Los Services podrán reutilizarse desde pruebas.
- **Sin ORM.** `pg` con consultas parametrizadas y transacciones.
- **Sin motor de plantillas adicional.** EJS con partials e includes; no se agrega `express-ejs-layouts`.
- **Sin carga de archivos.** Las imágenes se guardan como URL de texto (`image_url`). No se agrega `multer`.
- **Sin librería de CSRF.** Se usará cookie `SameSite=Lax`, solo `POST` para cambios y verificación de `Origin`/`Referer` en formularios autenticados. Es una decisión local para no agregar dependencias fuera del stack.
- **Pruebas con `node:test` y `node:assert`.** No se agrega framework de pruebas; las pruebas de integración usarán `fetch` contra la app levantada y PostgreSQL de Docker.

## 7. Roles y permisos

Los roles se guardan como slugs en la tabla `roles`; la interfaz muestra la etiqueta en español.

| Slug | Etiqueta | Permisos |
|---|---|---|
| `cliente` | Cliente | Catálogo, carrito, checkout con cuenta, sus pedidos, su perfil, su ticket |
| `empleado` | Empleado | Ver pedidos, aceptar pedidos, validar/rechazar pagos, asignar repartidor, entregar recogidas, consultar catálogo e inventario |
| `cocina` | Cocina | Ver pedidos pagados/aceptados y avanzar preparación hasta listo para despacho o recoger |
| `repartidor` | Repartidor | Ver solo sus entregas asignadas y actualizar `En camino`/`Entregado` |
| `administrador` | Administrador/dueño | Acceso total, configuración, personal, reportes y todas las operaciones |

- **Invitado** no es un rol de base de datos: compra sin cuenta y consulta su ticket con folio + token aleatorio.
- El rol `cajero` de la maqueta se interpreta como `empleado`; `cocina / despacho` como `cocina`; `dueño` como `administrador`.
- Los turnos de la maqueta (`Matutino`, `Vespertino`, `Madrugada`) no forman parte del alcance acordado y no se guardarán en la primera versión.
- Todo permiso se comprueba en backend con middleware; nunca solo ocultando botones en la vista.

## 8. Rutas Express

### Públicas

| Método | URL | Acceso | Controller | Vista / respuesta |
|---|---|---|---|---|
| GET | `/` | Público | `PublicController.home` | `views/public/home.ejs` |
| GET | `/catalogo` | Público | `ProductController.index` | `views/public/catalog.ejs` |
| GET | `/categorias` | Público | `CategoryController.index` | `views/public/categories.ejs` |
| GET | `/promociones` | Público | `PromotionController.index` | `views/public/promotions.ejs` |
| GET | `/producto/:id` | Público | `ProductController.show` | `views/public/product-detail.ejs` |
| GET | `/carrito` | Público | `CartController.show` | `views/checkout/cart.ejs` |
| POST | `/carrito/items` | Público | `CartController.add` | Redirect a `/carrito` |
| POST | `/carrito/items/:productId` | Público | `CartController.update` | Redirect a `/carrito` |
| POST | `/carrito/items/:productId/eliminar` | Público | `CartController.remove` | Redirect a `/carrito` |

### Acceso y cuenta

| Método | URL | Acceso | Controller | Vista / respuesta |
|---|---|---|---|---|
| GET | `/iniciar-sesion` | Público | `AuthController.showLogin` | `views/auth/login.ejs` |
| POST | `/iniciar-sesion` | Público, rate limit | `AuthController.login` | Redirect a `returnTo` o `/` |
| POST | `/cerrar-sesion` | Autenticado | `AuthController.logout` | Redirect a `/` |
| GET | `/crear-cuenta` | Público | `AuthController.showRegister` | `views/auth/register.ejs` |
| POST | `/crear-cuenta` | Público, rate limit | `AuthController.register` | Redirect a `/mi-perfil` |
| GET | `/mi-perfil` | `cliente` | `AccountController.show` | `views/account/profile.ejs` |
| POST | `/mi-perfil` | `cliente` | `AccountController.update` | Redirect a `/mi-perfil` |
| GET | `/mis-pedidos` | `cliente` | `OrderController.indexMine` | `views/account/orders.ejs` |
| GET | `/mis-pedidos/:folio` | `cliente` dueño | `OrderController.showMine` | `views/account/order-detail.ejs` |

### Checkout y ticket

| Método | URL | Acceso | Controller | Vista / respuesta |
|---|---|---|---|---|
| GET | `/checkout/acceso` | Público | `CheckoutController.showAccess` | `views/checkout/access.ejs` |
| POST | `/checkout/acceso/invitado` | Público | `CheckoutController.continueAsGuest` | Redirect a `/checkout/contacto` |
| GET | `/checkout/contacto` | Público | `CheckoutController.showContact` | `views/checkout/contact.ejs` |
| POST | `/checkout/contacto` | Público | `CheckoutController.saveContact` | Redirect a `/checkout/pago` |
| GET | `/checkout/pago` | Público | `CheckoutController.showPayment` | `views/checkout/payment.ejs` |
| POST | `/checkout/pago` | Público, rate limit | `CheckoutController.createOrder` | Redirect a `/checkout/confirmacion/:folio` |
| GET | `/checkout/confirmacion/:folio` | Dueño o token | `CheckoutController.showConfirmation` | `views/checkout/confirmation.ejs` |
| GET | `/ticket/:folio` | Dueño, staff o token | `TicketController.show` | `views/checkout/ticket.ejs` |

### Operación interna

| Método | URL | Acceso | Controller | Acción |
|---|---|---|---|---|
| GET | `/operacion/pedidos` | `empleado`, `administrador` | `OperationsController.index` | Bandeja de pedidos |
| POST | `/operacion/pedidos/:folio/aceptar` | `empleado`, `administrador` | `OperationsController.accept` | Descuenta stock en transacción |
| POST | `/operacion/pedidos/:folio/pago/validar` | `empleado`, `administrador` | `OperationsController.validatePayment` | Marca pago validado |
| POST | `/operacion/pedidos/:folio/pago/rechazar` | `empleado`, `administrador` | `OperationsController.rejectPayment` | Marca pago rechazado |
| POST | `/operacion/pedidos/:folio/estado` | `empleado`, `administrador` | `OperationsController.transition` | Cambios permitidos según rol |
| GET | `/cocina/pedidos` | `cocina`, `administrador` | `KitchenController.index` | Pedidos a preparar |
| POST | `/cocina/pedidos/:folio/avanzar` | `cocina`, `administrador` | `KitchenController.advance` | Avanza preparación |
| GET | `/reparto/entregas` | `repartidor`, `administrador` | `DeliveryController.index` | Solo entregas propias |
| POST | `/reparto/entregas/:id/estado` | `repartidor` dueño, `administrador` | `DeliveryController.update` | `En camino` / `Entregado` |

### Administración

| Método | URL | Acceso | Controller | Acción |
|---|---|---|---|---|
| GET | `/admin` | `administrador` | `AdminDashboardController.index` | Dashboard con reportes |
| GET | `/admin/productos` | `administrador` | `AdminProductController.index` | Listado |
| GET | `/admin/productos/nuevo` | `administrador` | `AdminProductController.create` | Formulario |
| POST | `/admin/productos` | `administrador` | `AdminProductController.store` | Crear |
| GET | `/admin/productos/:id/editar` | `administrador` | `AdminProductController.edit` | Formulario |
| POST | `/admin/productos/:id` | `administrador` | `AdminProductController.update` | Editar |
| POST | `/admin/productos/:id/estado` | `administrador` | `AdminProductController.toggle` | Activar/desactivar |
| GET | `/admin/categorias` | `administrador` | `AdminCategoryController.index` | Listado |
| POST | `/admin/categorias` | `administrador` | `AdminCategoryController.store` | Crear |
| POST | `/admin/categorias/:id` | `administrador` | `AdminCategoryController.update` | Editar |
| POST | `/admin/categorias/:id/estado` | `administrador` | `AdminCategoryController.toggle` | Activar/desactivar |
| GET | `/admin/precios` | `administrador` | `AdminPriceController.index` | Lista de precios |
| POST | `/admin/precios/:productId` | `administrador` | `AdminPriceController.update` | Cambiar precio base |
| GET | `/admin/promociones` | `administrador` | `AdminPromotionController.index` | Promociones |
| POST | `/admin/promociones` | `administrador` | `AdminPromotionController.store` | Crear |
| POST | `/admin/promociones/:id` | `administrador` | `AdminPromotionController.update` | Editar |
| POST | `/admin/promociones/:id/estado` | `administrador` | `AdminPromotionController.toggle` | Activar/desactivar |
| GET | `/admin/inventario` | `administrador` | `AdminInventoryController.index` | Materias primas |
| POST | `/admin/inventario/ingredientes` | `administrador` | `AdminInventoryController.saveIngredient` | Crear/editar |
| POST | `/admin/inventario/movimientos` | `administrador` | `AdminInventoryController.registerMovement` | Entrada/salida/merma/ajuste |
| GET | `/admin/pedidos` | `administrador` | `AdminOrderController.index` | Pedidos |
| GET | `/admin/pedidos/:folio` | `administrador` | `AdminOrderController.show` | Detalle |
| POST | `/admin/pedidos/:folio/aceptar` | `administrador` | `AdminOrderController.accept` | Aceptar y descontar stock |
| POST | `/admin/pedidos/:folio/pago/validar` | `administrador` | `AdminOrderController.validatePayment` | Validar pago |
| POST | `/admin/pedidos/:folio/pago/rechazar` | `administrador` | `AdminOrderController.rejectPayment` | Rechazar pago |
| POST | `/admin/pedidos/:folio/estado` | `administrador` | `AdminOrderController.transition` | Cambiar estado |
| POST | `/admin/pedidos/:folio/repartidor` | `administrador` | `AdminOrderController.assignCourier` | Asignar repartidor |
| GET | `/admin/personal` | `administrador` | `AdminUserController.index` | Usuarios y roles |
| POST | `/admin/personal` | `administrador` | `AdminUserController.store` | Crear |
| POST | `/admin/personal/:id` | `administrador` | `AdminUserController.update` | Editar |
| POST | `/admin/personal/:id/estado` | `administrador` | `AdminUserController.toggle` | Activar/desactivar |
| GET | `/admin/sucursales` | `administrador` | `AdminBranchController.index` | Sucursales |
| POST | `/admin/sucursales` | `administrador` | `AdminBranchController.store` | Crear |
| POST | `/admin/sucursales/:id` | `administrador` | `AdminBranchController.update` | Editar |
| GET | `/admin/reportes` | `administrador` | `AdminReportController.index` | Reporte con `?periodo=dia\|semana\|mes` |
| GET | `/admin/configuracion` | `administrador` | `AdminSettingsController.show` | Instrucciones de pago y datos ficticios |
| POST | `/admin/configuracion` | `administrador` | `AdminSettingsController.update` | Guardar configuración |

### Errores

| Método | URL | Respuesta |
|---|---|---|
| GET | `/403` | `views/errors/403.ejs` |
| GET | `/404` | `views/errors/404.ejs` |
| GET | `/500` | `views/errors/500.ejs` |
| — | catch-all | 404 con vista de error |

## 9. Contratos de servicios

| Service | Métodos | Recibe | Devuelve | Errores esperados |
|---|---|---|---|---|
| `AuthService` | `register`, `authenticate` | Datos normalizados | Usuario sin hash / sesión | `EMAIL_TAKEN`, `INVALID_CREDENTIALS`, `INACTIVE_USER` |
| `CatalogService` | `listProducts`, `getProduct`, `listCategories`, `listPromotions` | Filtros y paginación | Productos con precio final, categorías, promociones | `PRODUCT_NOT_FOUND` |
| `PricingService` | `finalPrice`, `bestDiscount` | Producto, fecha | Precio final y descuento aplicado | `INVALID_DISCOUNT` |
| `CartService` | `add`, `update`, `remove`, `get`, `summary` | Sesión y producto/cantidad | Líneas y totales | `PRODUCT_NOT_FOUND`, `OUT_OF_STOCK`, `INVALID_QUANTITY` |
| `CheckoutService` | `saveContact`, `createOrder` | Sesión, contacto, entrega, pago | Pedido creado con folio/token | `EMPTY_CART`, `INVALID_DELIVERY`, `OUT_OF_STOCK`, `PAYMENT_METHOD_NOT_ALLOWED` |
| `OrderService` | `accept`, `transition`, `assignCourier`, `listForUser`, `getByFolioAndToken` | Pedido, usuario, estado | Pedido actualizado | `ORDER_NOT_FOUND`, `INVALID_TRANSITION`, `PAYMENT_NOT_VALIDATED`, `FORBIDDEN` |
| `PaymentService` | `validate`, `reject` | Pedido, usuario | Pago actualizado | `PAYMENT_NOT_FOUND`, `PAYMENT_ALREADY_VALIDATED`, `INVALID_PAYMENT_STATE` |
| `InventoryService` | `registerMovement`, `listIngredients` | Ingrediente, tipo, cantidad | Movimiento y saldo | `INGREDIENT_NOT_FOUND`, `NEGATIVE_STOCK` |
| `UserService` | `list`, `create`, `update`, `toggle` | Datos de personal | Usuario | `EMAIL_TAKEN`, `ROLE_NOT_FOUND` |
| `BranchService` | `list`, `save` | Datos de sucursal | Sucursal | `BRANCH_NOT_FOUND`, `INVALID_SCHEDULE` |
| `PromotionService` | `list`, `save`, `toggle` | Promoción | Promoción | `INVALID_DISCOUNT`, `INVALID_DATES` |
| `ReportService` | `summary` | Periodo | Ventas, ingresos, unidades, productos, hora pico | `INVALID_PERIOD` |
| `SettingsService` | `get`, `update` | Clave/valor | Configuración | `SETTING_NOT_FOUND` |

### Flujo de creación de pedido

1. `CheckoutController.createOrder` valida con `express-validator`.
2. `CheckoutService.createOrder` abre una transacción `pg`.
3. Vuelve a leer el carrito desde la sesión y verifica stock y visibilidad de cada producto.
4. Calcula precio final con `PricingService` (mayor descuento válido, redondeo a 2 decimales).
5. Inserta `orders`, `order_items` (snapshot de nombre, precio y descuento), `payments` y primer registro de `order_status_history` con estado `recibido`.
6. Genera folio y token aleatorio; reintenta si hay colisión de folio.
7. Vacía el carrito de la sesión y confirma la transacción.
8. Redirige a la confirmación con el folio; el invitado recibe además el token para consultar su ticket.

**El stock se descuenta al aceptar el pedido**, no al crearlo. La aceptación vuelve a validar stock y se ejecuta en transacción. Si otro pedido consumió el stock, se rechaza con `OUT_OF_STOCK` y se conserva el pedido en `recibido` para que el personal lo resuelva.

## 10. Reglas de validación

### Normalización previa

| Dato | Limpieza |
|---|---|
| Texto | Quitar espacios al inicio/fin y dejar un solo espacio entre palabras |
| Correo | Quitar espacios y pasar a minúsculas |
| Teléfono | Quitar espacios, guiones y paréntesis |
| Número | Convertir de texto a número; si no se puede, error de tipo |
| Fecha | Guardar como `AAAA-MM-DD` |
| Casilla | Convertir a booleano |
| Contraseña | No se modifica |

Un texto con solo espacios cuenta como vacío. La normalización devuelve una copia; el Service recibe datos limpios.

### Orden de validación

1. Obligatorio.
2. Tipo.
3. Mínimo.
4. Máximo.
5. Formato.
6. Opciones.
7. Regla especial o comparación entre campos.

Se detiene en el primer error de cada campo, pero recorre todos los campos antes de responder. Los errores se agrupan por campo.

### Formularios y campos

#### Inicio de sesión

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `email` | Correo electrónico | correo | Sí | 5 | 254 | Correo válido, minúsculas | `tucorreo@ejemplo.com` | — |
| `password` | Contraseña | contraseña | Sí | 8 | 72 | Texto libre | `••••••••` | Mínimo 8 caracteres |

#### Crear cuenta

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `nombre` | Nombre completo | texto | Sí | 3 | 120 | Letras, espacios y acentos | `Javier Méndez` | — |
| `email` | Correo electrónico | correo | Sí | 5 | 254 | Correo válido, único, minúsculas | `tucorreo@ejemplo.com` | Lo usarás para iniciar sesión |
| `telefono` | Teléfono | teléfono | Sí | 10 | 15 | 10–15 dígitos | `418 123 4567` | — |
| `password` | Contraseña | contraseña | Sí | 8 | 72 | Texto libre | `••••••••` | Mínimo 8 caracteres |
| `password_confirm` | Confirmar contraseña | contraseña | Sí | 8 | 72 | Debe coincidir con `password` | `••••••••` | — |

#### Carrito

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `quantity` | Cantidad | número | Sí | 1 | stock | Entero, no mayor al stock | `1` | No puedes pedir más de las existencias |

#### Checkout: contacto y entrega

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `nombre` | Nombre completo | texto | Sí | 3 | 120 | Letras, espacios y acentos | `Javier Méndez` | — |
| `telefono` | Teléfono / WhatsApp | teléfono | Sí | 10 | 15 | 10–15 dígitos | `418 123 4567` | — |
| `correo` | Correo electrónico | correo | Sí | 5 | 254 | Correo válido, minúsculas | `tucorreo@ejemplo.com` | Aquí se envía el ticket y el folio |
| `entrega` | Tipo de entrega | selector | Sí | — | — | `domicilio` o `recogida` | — | — |
| `calle` | Calle | texto | Solo domicilio | 3 | 120 | Texto libre | `Av. Hidalgo` | — |
| `numeroExterior` | Número exterior | texto | Solo domicilio | 1 | 20 | Texto libre | `123` | — |
| `numeroInterior` | Número interior | texto | No | 0 | 20 | Texto libre | `B` | Opcional |
| `colonia` | Colonia | texto | Solo domicilio | 3 | 100 | Texto libre | `Centro` | — |
| `codigoPostal` | Código postal | texto | Solo domicilio | 5 | 5 | 5 dígitos | `37800` | — |
| `referencias` | Referencias | área de texto | No | 0 | 300 | Texto libre | `Entre calles, portón negro…` | Ayuda a encontrar el domicilio |
| `sucursal` | Sucursal | selector | Solo recogida | — | — | ID de sucursal activa | `Selecciona una opción` | — |
| `horario` | Horario estimado | selector | Solo recogida | — | — | Opción válida del horario de la sucursal | `Selecciona una opción` | — |

Regla especial: si `entrega = domicilio`, `calle`, `numeroExterior`, `colonia` y `codigoPostal` son obligatorios y `sucursal`/`horario` se ignoran. Si `entrega = recogida`, `sucursal` y `horario` son obligatorios y los datos de dirección se ignoran. No se cobra envío ni impuestos.

#### Checkout: pago

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `metodo` | Método de pago | selector | Sí | — | — | `transferencia` o `terminal` | — | Terminal solo para recogida |
| `referencia` | Referencia de transferencia | texto | No | 0 | 100 | Texto libre | `Folio o referencia` | No subas comprobantes; es solo texto |
| `terminos` | Acepto términos | casilla | Sí | — | — | Verdadero | — | — |

Regla especial: `terminal` solo se permite si `entrega = recogida`. La transferencia queda `pending`; la terminal también queda `pending` hasta que el personal la valide. No se guardan datos de tarjeta.

#### Producto (administración)

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `sku` | SKU | texto | Sí | 2 | 32 | Único, mayúsculas/números/guiones | `PD-001` | — |
| `nombre` | Nombre | texto | Sí | 3 | 150 | Texto libre | `Concha de vainilla` | — |
| `categoria_id` | Categoría | selector | Sí | — | — | Categoría activa | `Selecciona una opción` | — |
| `descripcion` | Descripción | área de texto | No | 0 | 500 | Texto libre | `Concha tradicional…` | — |
| `precio_base` | Precio base | número | Sí | 0.01 | 999999.99 | Decimal, 2 decimales | `15.00` | — |
| `descuento_porcentaje` | Descuento | número | No | 0 | 100 | Porcentaje, 2 decimales | `0` | Se aplica el mayor descuento vigente |
| `stock` | Existencias | número | Sí | 0 | 999999 | Entero | `20` | — |
| `stock_minimo` | Mínimo | número | Sí | 0 | 999999 | Entero | `5` | — |
| `imagen_url` | Imagen | URL | No | 0 | 500 | URL `http(s)` | `https://…` | No se suben archivos en esta versión |
| `activo` | Visible | casilla | No | — | — | Booleano | — | — |
| `temporada` | Producto de temporada | casilla | No | — | — | Booleano | — | — |

#### Categoría

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `nombre` | Nombre de la categoría | texto | Sí | 2 | 80 | Único, sin distinguir mayúsculas | `Pan dulce` | — |
| `descripcion` | Descripción | área de texto | No | 0 | 300 | Texto libre | `Productos de panadería dulce` | — |
| `activo` | Activa | casilla | No | — | — | Booleano | — | — |

#### Precio y promoción

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `precio_base` | Nuevo precio | número | Sí | 0.01 | 999999.99 | Decimal, 2 decimales | `16.00` | — |
| `nombre` | Nombre de la promoción | texto | Sí | 3 | 120 | Texto libre | `10% en pan dulce` | — |
| `descuento_porcentaje` | Descuento | número | Sí | 0 | 100 | Porcentaje, 2 decimales | `10` | No se acumula con otra promoción |
| `inicio` | Inicio | fecha | Sí | — | — | Fecha válida `AAAA-MM-DD` | — | — |
| `fin` | Fin | fecha | Sí | — | — | Fecha válida, posterior a inicio | — | — |
| `objetivo_tipo` | Aplica a | selector | Sí | — | — | `producto` o `categoria` | — | — |
| `producto_id` | Producto | selector | Si objetivo producto | — | — | Producto activo | `Selecciona una opción` | — |
| `categoria_id` | Categoría | selector | Si objetivo categoría | — | — | Categoría activa | `Selecciona una opción` | — |
| `activo` | Activa | casilla | No | — | — | Booleano | — | — |

#### Inventario

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `ingrediente_id` | Insumo | selector | Sí | — | — | Insumo activo | `Selecciona una opción` | — |
| `tipo` | Tipo | selector | Sí | — | — | `entrada`, `salida`, `merma`, `ajuste` | — | — |
| `cantidad` | Cantidad | número | Sí | 0.001 | 999999.999 | Decimal, 3 decimales | `10` | — |
| `motivo` | Proveedor / motivo | texto | No | 0 | 200 | Texto libre | `Compra semanal` | — |
| `nombre` | Nombre del insumo | texto | Sí al crear | 2 | 100 | Único | `Harina de trigo` | — |
| `unidad` | Unidad | selector | Sí | — | — | `kg`, `g`, `l`, `ml`, `pza` | — | — |
| `minimo` | Mínimo | número | Sí | 0 | 999999.999 | Decimal, 3 decimales | `25` | — |

#### Personal

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `nombre` | Nombre completo | texto | Sí | 3 | 120 | Texto libre | `Ana Ramírez` | — |
| `email` | Correo | correo | Sí | 5 | 254 | Único, minúsculas | `ana@panaderia.local` | — |
| `telefono` | Teléfono | teléfono | Sí | 10 | 15 | 10–15 dígitos | `418 123 4567` | — |
| `rol_id` | Rol | selector | Sí | — | — | Rol existente | `Selecciona una opción` | — |
| `password` | Contraseña temporal | contraseña | Sí al crear | 8 | 72 | Texto libre | `••••••••` | Se hashea antes de guardar |
| `activo` | Activo | casilla | No | — | — | Booleano | — | — |

#### Sucursal

| Campo | Etiqueta | Control | Obligatorio | Mín. | Máx. | Formato / regla | Placeholder | Ayuda visible |
|---|---|---|---|---|---|---|---|---|
| `nombre` | Nombre | texto | Sí | 2 | 120 | Único | `Sucursal Demo` | — |
| `direccion` | Dirección | texto | Sí | 5 | 200 | Texto libre | `Av. Hidalgo 123, Centro` | — |
| `telefono` | Teléfono | teléfono | No | 10 | 15 | 10–15 dígitos | `418 123 4567` | — |
| `horario` | Horario | texto / estructura | Sí | — | — | Lunes–sábado 08:00–20:00, domingo cerrado | — | Editable por sucursal |
| `activo` | Activa | casilla | No | — | — | Booleano | — | — |

## 11. Modelo físico predeterminado

Este es el diseño que implementará la sesión 02. No es una migración aplicada.

### Convenciones

- IDs: `BIGSERIAL PRIMARY KEY` salvo `settings` (clave textual) y `session` (administrada por `connect-pg-simple`).
- Dinero: `NUMERIC(12,2)` en MXN.
- Cantidades de materia prima: `NUMERIC(12,3)`.
- Fechas: `TIMESTAMPTZ`.
- Correos: `VARCHAR(254) NOT NULL` con `CHECK (email = lower(email))` e índice único.
- Booleanos con `NOT NULL DEFAULT`.
- Borrado lógico con `is_active`/`activo`; no se borran productos con historial.
- Nombres de columnas en inglés técnico para mantener consistencia con `pg`; etiquetas en español en la interfaz.

### Tablas

#### `roles`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `slug` | `VARCHAR(30)` | `UNIQUE NOT NULL` |
| `name` | `VARCHAR(60)` | `NOT NULL` |
| `description` | `TEXT` | — |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Slugs: `cliente`, `empleado`, `cocina`, `repartidor`, `administrador`.

#### `users`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `role_id` | `BIGINT` | `NOT NULL REFERENCES roles(id)` |
| `full_name` | `VARCHAR(120)` | `NOT NULL` |
| `email` | `VARCHAR(254)` | `NOT NULL`, `UNIQUE`, minúsculas |
| `phone` | `VARCHAR(20)` | `NOT NULL` |
| `password_hash` | `TEXT` | `NOT NULL` |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Índice único en `lower(email)`. Nunca se guarda contraseña en texto plano.

#### `categories`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `name` | `VARCHAR(80)` | `NOT NULL`, único sin distinguir mayúsculas |
| `description` | `TEXT` | — |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

#### `products`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `sku` | `VARCHAR(32)` | `UNIQUE NOT NULL` |
| `name` | `VARCHAR(150)` | `NOT NULL` |
| `description` | `TEXT` | — |
| `category_id` | `BIGINT` | `NOT NULL REFERENCES categories(id)` |
| `base_price` | `NUMERIC(12,2)` | `NOT NULL CHECK (base_price >= 0)` |
| `discount_percent` | `NUMERIC(5,2)` | `NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100)` |
| `stock` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (stock >= 0)` |
| `min_stock` | `INTEGER` | `NOT NULL DEFAULT 5 CHECK (min_stock >= 0)` |
| `image_url` | `TEXT` | — |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` |
| `is_seasonal` | `BOOLEAN` | `NOT NULL DEFAULT false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Disponible para venta si `is_active = true AND stock > 0`. El precio final no se guarda en el producto: se calcula con `base_price`, `discount_percent` y la mejor promoción vigente.

#### `promotions`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `name` | `VARCHAR(120)` | `NOT NULL` |
| `description` | `TEXT` | — |
| `discount_percent` | `NUMERIC(5,2)` | `NOT NULL CHECK (discount_percent BETWEEN 0 AND 100)` |
| `starts_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `ends_at` | `TIMESTAMPTZ` | `NOT NULL`, `CHECK (ends_at > starts_at)` |
| `product_id` | `BIGINT` | `REFERENCES products(id)` |
| `category_id` | `BIGINT` | `REFERENCES categories(id)` |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

`CHECK ((product_id IS NOT NULL)::int + (category_id IS NOT NULL)::int = 1)`: una promoción aplica a un producto o a una categoría, no a ambos. No se acumulan: se elige la de mayor porcentaje vigente.

#### `ingredients`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `name` | `VARCHAR(100)` | `UNIQUE NOT NULL` |
| `quantity` | `NUMERIC(12,3)` | `NOT NULL DEFAULT 0 CHECK (quantity >= 0)` |
| `unit` | `VARCHAR(10)` | `NOT NULL` |
| `min_quantity` | `NUMERIC(12,3)` | `NOT NULL DEFAULT 0 CHECK (min_quantity >= 0)` |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

#### `inventory_movements`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `ingredient_id` | `BIGINT` | `NOT NULL REFERENCES ingredients(id)` |
| `movement_type` | `VARCHAR(12)` | `NOT NULL CHECK (movement_type IN ('entrada','salida','merma','ajuste'))` |
| `quantity` | `NUMERIC(12,3)` | `NOT NULL CHECK (quantity > 0)` |
| `previous_quantity` | `NUMERIC(12,3)` | `NOT NULL` |
| `resulting_quantity` | `NUMERIC(12,3)` | `NOT NULL CHECK (resulting_quantity >= 0)` |
| `reason` | `TEXT` | — |
| `created_by` | `BIGINT` | `REFERENCES users(id)` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

#### `branches`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `name` | `VARCHAR(120)` | `UNIQUE NOT NULL` |
| `address` | `VARCHAR(200)` | `NOT NULL` |
| `phone` | `VARCHAR(20)` | — |
| `schedule` | `JSONB` | `NOT NULL`, horario por día |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Horario semilla: lunes–sábado `08:00`–`20:00`, domingo cerrado. La estructura JSON permite editar cada día sin migrar.

#### `orders`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `folio` | `VARCHAR(24)` | `UNIQUE NOT NULL` |
| `public_token` | `VARCHAR(64)` | `UNIQUE NOT NULL` |
| `user_id` | `BIGINT` | `REFERENCES users(id)`; `NULL` para invitado |
| `customer_name` | `VARCHAR(120)` | `NOT NULL` |
| `customer_email` | `VARCHAR(254)` | `NOT NULL`, minúsculas |
| `customer_phone` | `VARCHAR(20)` | `NOT NULL` |
| `delivery_type` | `VARCHAR(10)` | `NOT NULL CHECK (delivery_type IN ('domicilio','recogida'))` |
| `address_line` | `VARCHAR(200)` | Solo domicilio |
| `address_number` | `VARCHAR(20)` | Solo domicilio |
| `address_interior` | `VARCHAR(20)` | — |
| `neighborhood` | `VARCHAR(100)` | Solo domicilio |
| `postal_code` | `VARCHAR(5)` | Solo domicilio |
| `address_references` | `TEXT` | — |
| `branch_id` | `BIGINT` | `REFERENCES branches(id)`; solo recogida |
| `pickup_at` | `TIMESTAMPTZ` | Solo recogida |
| `status` | `VARCHAR(24)` | `NOT NULL DEFAULT 'recibido' CHECK (status IN ('recibido','en_preparacion','listo_despacho','en_camino','listo_recoger','entregado'))` |
| `subtotal` | `NUMERIC(12,2)` | `NOT NULL CHECK (subtotal >= 0)` |
| `discount_total` | `NUMERIC(12,2)` | `NOT NULL DEFAULT 0 CHECK (discount_total >= 0)` |
| `total` | `NUMERIC(12,2)` | `NOT NULL CHECK (total >= 0)` |
| `accepted_at` | `TIMESTAMPTZ` | — |
| `delivered_at` | `TIMESTAMPTZ` | — |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Restricciones de modalidad:

- `domicilio`: `address_line`, `address_number`, `neighborhood`, `postal_code` obligatorios; `branch_id` y `pickup_at` nulos.
- `recogida`: `branch_id` y `pickup_at` obligatorios; datos de dirección nulos.
- No hay columnas de impuestos ni envío: `total = subtotal - discount_total`.
- `status` no incluye `cancelado`; las cancelaciones quedan fuera del alcance.

#### `order_items`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `order_id` | `BIGINT` | `NOT NULL REFERENCES orders(id) ON DELETE CASCADE` |
| `product_id` | `BIGINT` | `REFERENCES products(id) ON DELETE SET NULL` |
| `product_name` | `VARCHAR(150)` | `NOT NULL` (snapshot) |
| `unit_price` | `NUMERIC(12,2)` | `NOT NULL CHECK (unit_price >= 0)` (precio final del momento) |
| `unit_discount_percent` | `NUMERIC(5,2)` | `NOT NULL DEFAULT 0 CHECK (unit_discount_percent BETWEEN 0 AND 100)` |
| `quantity` | `INTEGER` | `NOT NULL CHECK (quantity > 0)` |
| `line_total` | `NUMERIC(12,2)` | `NOT NULL CHECK (line_total >= 0)` |

El detalle nunca se recalcula con precios actuales.

#### `payments`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `order_id` | `BIGINT` | `UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE` |
| `method` | `VARCHAR(16)` | `NOT NULL CHECK (method IN ('transferencia','terminal'))` |
| `status` | `VARCHAR(12)` | `NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','validated','rejected'))` |
| `amount` | `NUMERIC(12,2)` | `NOT NULL CHECK (amount >= 0)` (importe del pedido al crear el pago) |
| `transfer_reference` | `TEXT` | — |
| `validated_by` | `BIGINT` | `REFERENCES users(id)` |
| `validated_at` | `TIMESTAMPTZ` | — |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Una sola forma de pago por pedido en la primera versión. `terminal` solo se permite para pedidos con `delivery_type = 'recogida'`; se valida en Service y en pruebas. No se guardan datos bancarios ni de tarjeta.

#### `deliveries`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `order_id` | `BIGINT` | `UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE` |
| `courier_id` | `BIGINT` | `REFERENCES users(id)` |
| `status` | `VARCHAR(16)` | `NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','assigned','in_transit','delivered'))` |
| `assigned_at` | `TIMESTAMPTZ` | — |
| `delivered_at` | `TIMESTAMPTZ` | — |
| `notes` | `TEXT` | — |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Solo para domicilio. El repartidor solo ve y actualiza sus propios registros.

#### `order_status_history`

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `BIGSERIAL` | PK |
| `order_id` | `BIGINT` | `NOT NULL REFERENCES orders(id) ON DELETE CASCADE` |
| `previous_status` | `VARCHAR(24)` | — |
| `new_status` | `VARCHAR(24)` | `NOT NULL` |
| `changed_by` | `BIGINT` | `REFERENCES users(id)` |
| `note` | `TEXT` | — |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

#### `settings`

| Columna | Tipo | Restricción |
|---|---|---|
| `key` | `VARCHAR(60)` | PK |
| `value` | `JSONB` | `NOT NULL` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Se usa para datos configurables: nombre del negocio, instrucciones de transferencia ficticias, moneda, zona horaria y textos de contacto. Justificación: las reglas piden datos de pago y horarios configurables; no se duplican en el código.

#### `session`

La crea `connect-pg-simple` (`session` con `sid`, `sess`, `expire`). No se crea tabla de carrito: el carrito vive dentro de `sess`.

### Relaciones

- `roles 1—N users`
- `categories 1—N products`
- `products 1—N promotions` (o `categories 1—N promotions`)
- `orders 1—N order_items`
- `orders 1—1 payments`
- `orders 1—1 deliveries`
- `orders 1—N order_status_history`
- `ingredients 1—N inventory_movements`
- `branches 1—N orders`
- `users 1—N orders`, `users 1—N deliveries` (repartidor), `users 1—N inventory_movements`

### Índices

- `users (lower(email))` único.
- `products (category_id)`, `products (is_active, stock)`.
- `promotions (product_id)`, `promotions (category_id)`, `promotions (is_active, starts_at, ends_at)`.
- `orders (folio)` único, `orders (public_token)` único, `orders (status, created_at)`, `orders (user_id)`.
- `order_items (order_id)`.
- `payments (order_id)` único, `payments (status)`.
- `deliveries (courier_id, status)`.
- `order_status_history (order_id, created_at)`.
- `inventory_movements (ingredient_id, created_at)`.

### Máquina de estados

| Estado actual | Siguiente | Quién | Condición |
|---|---|---|---|
| `recibido` | `en_preparacion` | cocina, administrador | Transferencia validada; pedido aceptado y stock descontado |
| `en_preparacion` | `listo_despacho` | cocina, administrador | Solo domicilio |
| `en_preparacion` | `listo_recoger` | cocina, administrador | Solo recogida |
| `listo_despacho` | `en_camino` | repartidor asignado, administrador | Repartidor asignado |
| `en_camino` | `entregado` | repartidor asignado, administrador | Pago validado |
| `listo_recoger` | `entregado` | empleado, administrador | Pago validado |

- La aceptación (`accepted_at`) la realizan empleado o administrador y descuenta stock en transacción.
- Un pedido con transferencia `pending` no puede pasar a `en_preparacion`.
- Un pedido con terminal `pending` sí puede prepararse, pero no entregarse hasta validar el pago.
- Cada transición inserta un registro en `order_status_history`.

### Reglas de precios

1. Descuento aplicable = máximo entre `products.discount_percent` y el mayor `promotions.discount_percent` vigente para el producto o su categoría.
2. El descuento se limita a 0–100.
3. `precio_final = round2(base_price * (1 - descuento / 100))`.
4. `line_total = round2(precio_final * quantity)`.
5. `subtotal = suma(line_total)`; `discount_total = suma((base_price - unit_price) * quantity)`; `total = subtotal`.
6. No se acumulan promociones, no hay impuestos ni envío.

### Reglas de reportes

- Zona de presentación y agrupación: `America/Mexico_City`.
- Filtros: día actual, semana actual y mes actual.
- Ventas y unidades: pedidos con `status = 'entregado'`.
- Ingresos: `SUM(payments.amount)` de pedidos entregados con `payments.status = 'validated'`. Para esto se agrega `payments.amount NUMERIC(12,2) NOT NULL` (importe validado).
- Hora pico: agrupar pedidos entregados por hora de `orders.created_at` convertida a `America/Mexico_City`.
- Productos más vendidos: `SUM(order_items.quantity)` de pedidos entregados.
- No se muestran datos ficticios como ventas reales.

## 12. Configuración y entorno local

### Variables de entorno

| Variable | Default local | Uso |
|---|---|---|
| `NODE_ENV` | `development` | Modo de ejecución |
| `PORT` | `3000` | Puerto interno de Express |
| `POSTGRES_DB` | `panaderia_dev` | Base de datos |
| `POSTGRES_USER` | `panaderia_dev` | Usuario |
| `POSTGRES_PASSWORD` | `panaderia_dev_only` | Contraseña ficticia local |
| `DB_HOST` | `db` | Servicio PostgreSQL en Docker |
| `DB_PORT` | `5432` | Puerto interno |
| `SESSION_SECRET` | `local_dev_session_secret` | Firma de sesión |
| `ADMIN_EMAIL` | `admin@panaderia.local` | Cuenta administradora |
| `ADMIN_PASSWORD` | `panaderia_dev_only` | Contraseña administradora |
| `DEMO_USER_PASSWORD` | `panaderia_dev_only` | Contraseña de cuentas demo |
| `TZ` | `America/Mexico_City` | Zona horaria del proceso |

Nunca se usan estos valores en producción. `.env` no se versiona; `.env.example` sí, sin secretos reales.

### Docker Compose

| Servicio | Imagen | Puertos | Notas |
|---|---|---|---|
| `nginx` | `nginx:1.30-alpine` | `8080:80` | Proxy inverso a `app:3000`; sirve estáticos |
| `app` | `node:26-alpine` | interno `3000` | Express + EJS; espera a PostgreSQL |
| `db` | `postgres:16-alpine` | sin publicar | Volumen persistente; healthcheck |

- PostgreSQL se alcanza por `DB_HOST=db`, nunca por `localhost` desde el contenedor.
- El backend aplica migraciones y seed de desarrollo al iniciar o mediante comandos explícitos.
- Nginx expone solo `http://localhost:8080`.

### Sesión y cookies

- `express-session` con `connect-pg-simple`.
- Cookie `panaderia.sid`, `httpOnly: true`, `sameSite: 'lax'`, `secure: false` en local, `maxAge` 7 días.
- `rolling: true` para renovar la sesión con actividad.
- El carrito se guarda en `req.session.cart`; no se crea tabla de carrito.

### Seguridad

- `helmet` con CSP adaptada a Tailwind CDN y scripts inline mientras existan; en producción se eliminan CDN e inline y se endurece la CSP.
- `express-rate-limit` en login, registro y checkout.
- `express-validator` en todos los formularios.
- `bcryptjs` con costo 10–12.
- Sin secretos en el repositorio.
- Sin datos de tarjeta ni comprobantes de transferencia.
- Cambios de estado solo por `POST` y con verificación de rol en backend.

### Scripts previstos

| Script | Acción |
|---|---|
| `npm start` | Inicia `src/server.js` |
| `npm run dev` | `node --watch src/server.js` |
| `npm run migrate` | `node-pg-migrate up` |
| `npm run migrate:down` | `node-pg-migrate down` |
| `npm run seed` | Ejecuta `seeds/dev.js` solo en desarrollo |
| `npm test` | `node --test` |

## 13. Mapeo de pantallas y cambios requeridos

| Pantalla actual | Ruta nueva | Cambios necesarios | Sesión |
|---|---|---|---|
| `index.html` | `/` | EJS, datos de categorías/productos, navegación por rutas | 04 |
| `tienda-catalogo.html` | `/catalogo` | Productos desde PostgreSQL, filtros por query, stock real | 04 |
| `tienda-categorias.html` | `/categorias` | Categorías desde PostgreSQL, filtros | 04 |
| `tienda-promociones.html` | `/promociones` | Solo promociones porcentuales vigentes; quitar 2x1 | 04/07 |
| `tienda-producto-detalle.html` | `/producto/:id` | Precio calculado en servidor; quitar `$15.30/$18.00` fijos; stock real | 04 |
| `checkout-carrito.html` | `/carrito` | Carrito de sesión, cantidades validadas, sin `localStorage` | 04 |
| `checkout-acceso.html` | `/checkout/acceso` | Login real, quitar credenciales demo visibles, quitar “¿La olvidaste?” | 03/05 |
| `checkout-contacto-entrega.html` | `/checkout/contacto` | Validación de servidor, sucursales/horarios desde DB, sin envío | 05 |
| `checkout-pago.html` | `/checkout/pago` | Quitar PayPal, efectivo y CLABE; dejar transferencia y terminal; terminal solo recogida; instrucciones ficticias | 05 |
| `checkout-pago-rechazado.html` | — | No usar en el flujo v1; se conserva el archivo hasta la sesión 05 | 05 |
| `checkout-confirmacion.html` | `/checkout/confirmacion/:folio` | Datos reales, pago pendiente/validado, token de invitado | 05 |
| `checkout-ticket.html` | `/ticket/:folio` | Folio/token reales, sin PayPal, estado de pago real | 05 |
| `iniciar-sesion.html` | `/iniciar-sesion` | Login real, sin credenciales demo visibles | 03 |
| `cliente-crear-cuenta.html` | `/crear-cuenta` | Habilitar formulario, agregar teléfono, validación y hash | 03 |
| `cliente-perfil.html` | `/mi-perfil` | Pedidos y direcciones desde PostgreSQL; quitar nota de demo | 03/05 |
| `admin-dashboard.html` | `/admin` | Reportes reales; quitar cifras fijas | 08 |
| `admin-catalogo.html` | `/admin/productos` | CRUD real, borrado lógico, imagen por URL, sin archivo | 07 |
| `admin-categorias.html` | `/admin/categorias` | CRUD real | 07 |
| `admin-precios.html` | `/admin/precios` y `/admin/promociones` | Precios reales; promociones porcentuales; quitar 2x1 y “Cancelar” | 07 |
| `admin-inventario.html` | `/admin/inventario` | Materias primas y movimientos reales; merma como salida | 07 |
| `admin-pedidos.html` | `/admin/pedidos` | Pedidos reales; estados; validar pagos; quitar “Cancelado” y “Tarjeta en línea” | 06 |
| `admin-personal.html` | `/admin/personal` | Usuarios/roles reales; `cajero`→`empleado`, `cocina/despacho`→`cocina`; quitar turnos | 03/07 |
| `admin-sucursales.html` | `/admin/sucursales` | CRUD real; seed `Sucursal Demo`; horario editable | 07 |

### Inconsistencias concretas detectadas

- `tienda-producto-detalle.html` muestra `$15.30` y precio anterior `$18.00`; `app.js` usa `$15.00`.
- `checkout-acceso.html` muestra un resumen fijo de `$355.00` con productos y precios que no coinciden con el carrito.
- `checkout-confirmacion.html`, `checkout-ticket.html` y `checkout-pago.html` muestran `$390.00` con envío de `$35.00`; la regla prohíbe envío.
- `checkout-pago.html` ofrece PayPal, SPEI/CLABE y efectivo; la regla solo permite transferencia/depósito y terminal física.
- `checkout-pago-rechazado.html` describe un rechazo de PayPal; no aplica al alcance.
- `admin-pedidos.html` muestra “Cancelado”, “Tarjeta en línea” y “Tarjeta al recibir”; no son estados/métodos válidos.
- `admin-precios.html` muestra promoción 2x1 y “Cancelar”; la regla solo permite porcentaje y activar/desactivar.
- `admin-personal.html` usa roles `Cajero` y `Cocina / Despacho`; se normalizan a `empleado` y `cocina`.
- `admin-sucursales.html` muestra dos sucursales; el seed acordado es una `Sucursal Demo`.
- `admin-dashboard.html` muestra ventas, pedidos y alertas fijos; deben salir de PostgreSQL.
- `admin-catalogo.html` dice “Mostrando 4 de 48 productos” sin paginación real.
- `cliente-crear-cuenta.html` tiene el botón deshabilitado y no incluye `app.js`.
- `iniciar-sesion.html` y `checkout-acceso.html` muestran credenciales demo en el HTML; se retiran de la vista.

## 14. Datos semilla locales

### Roles y usuarios

| Correo | Rol | Contraseña |
|---|---|---|
| `admin@panaderia.local` | administrador | `panaderia_dev_only` |
| `empleado@panaderia.local` | empleado | `panaderia_dev_only` |
| `cocina@panaderia.local` | cocina | `panaderia_dev_only` |
| `repartidor@panaderia.local` | repartidor | `panaderia_dev_only` |
| `cliente@panaderia.local` | cliente | `panaderia_dev_only` |

Los hashes se generan con `bcryptjs` al ejecutar el seed. El seed solo corre con `NODE_ENV=development`.

### Sucursal

- Nombre: `Sucursal Demo`
- Dirección ficticia: `Av. Hidalgo 123, Centro, Dolores Hidalgo, Gto.`
- Teléfono ficticio: `418 123 4567`
- Horario: lunes–sábado `08:00`–`20:00`; domingo cerrado.

### Categorías

`Pan dulce`, `Pan salado`, `Pasteles`, `Bebidas`. `Bebidas` puede quedar sin productos en la primera versión.

### Productos

Se reutilizan nombres, precios, descripciones e imágenes de la demo. Todos con stock 20 y mínimo 5, salvo que una prueba necesite un agotado.

| SKU | Nombre | Categoría | Precio base | Stock | Mínimo |
|---|---|---|---|---|---|
| `PD-001` | Concha de vainilla | Pan dulce | 15.00 | 20 | 5 |
| `PS-004` | Baguette tradicional | Pan salado | 25.00 | 20 | 5 |
| `PA-012` | Pastel de tres leches | Pasteles | 100.00 | 20 | 5 |
| `PD-020` | Pan de muerto | Pan dulce | 32.00 | 20 | 5 |
| `PD-005` | Croissant de mantequilla | Pan dulce | 28.00 | 20 | 5 |

La promoción 2x1 de la demo se sustituye por una promoción porcentual equivalente o por un descuento simple (por ejemplo, `50 %` en concha) para respetar la regla de solo porcentajes. La vista debe mostrar el porcentaje, no “2x1”.

### Materias primas

Se reutilizan los insumos y niveles de la maqueta para que las alertas del dashboard tengan sentido:

| Insumo | Cantidad | Unidad | Mínimo |
|---|---|---|---|
| Harina de trigo | 8 | kg | 25 |
| Mantequilla | 3 | kg | 10 |
| Levadura | 1.2 | kg | 1 |
| Azúcar | 40 | kg | 15 |

### Instrucciones de transferencia

Texto ficticio en `settings`, por ejemplo:

> Esta es una simulación local. No transfieras dinero real. Los datos bancarios son ficticios y solo sirven para probar el flujo de validación manual.

## 15. Errores y respuestas comunes

| Situación | HTTP | Respuesta HTML | Respuesta interna |
|---|---|---|---|
| Validación | 400 | Re-renderiza la vista con `errors` por campo y datos previos | `{ error: { code: 'VALIDATION_ERROR', fields } }` |
| Sin sesión | 401 | Redirect a `/iniciar-sesion?returnTo=...` | `{ error: { code: 'AUTH_REQUIRED' } }` |
| Sin permiso | 403 | `views/errors/403.ejs` | `{ error: { code: 'FORBIDDEN' } }` |
| No encontrado | 404 | `views/errors/404.ejs` | `{ error: { code: 'NOT_FOUND' } }` |
| Conflicto de negocio | 409 | Re-renderiza con mensaje flash | `{ error: { code: 'CONFLICT', message } }` |
| Error inesperado | 500 | `views/errors/500.ejs` | `{ error: { code: 'INTERNAL_ERROR' } }` |

- Los errores de campo se muestran junto al control y se conserva lo escrito.
- Los mensajes de negocio (correo repetido, stock insuficiente, transición inválida) se muestran como flash.
- No se exponen trazas ni detalles de SQL al usuario.

## 16. Verificación de la sesión

Se ejecutó `node agents/sesiones/sesion-01/verificar.mjs`. Resultado completo en `agents/sesiones/sesion-01/verificacion.md`.

Resumen:

- 23 páginas HTML revisadas.
- 23 enlaces/recursos locales distintos; **0 enlaces rotos**.
- Todas las páginas tienen `lang`, `charset`, `viewport` y `title`.
- 7 formularios detectados (login, registro, acceso checkout, contacto/entrega, pago, categoría, sucursal).
- Tailwind CDN presente en las 23 páginas.
- `app.js` usa 7 claves de `localStorage`.
- 5 productos semilla: concha, baguette, pastel, pan de muerto y croissant.
- No existen `package.json`, `package-lock.json`, Docker, `src/`, `views/`, `migrations/` ni `.env.example`.
- Se detectaron las contradicciones esperadas: PayPal, CLABE/SPEI, efectivo, envío `$35`, 2x1, “cancelado”, “tarjeta en línea”, credenciales demo y “pagado”.

## 17. Supuestos y pendientes

### Supuestos aplicados

- Se mantiene la marca y el diseño cálido de `Dulces Delicias`; no se renombra la panadería.
- El proyecto se llama `Panaderia-WEB` solo a nivel de repositorio.
- Los IDs técnicos son `BIGSERIAL`; los folios y tokens se generan en el servidor.
- El folio tendrá un formato legible, por ejemplo `DD-20261204-0001`, y el token será aleatorio de al menos 32 caracteres.
- Una sola forma de pago por pedido en v1; no hay pagos parciales.
- El pago rechazado puede corregirse y volver a `pending` por el personal; no hay reembolsos.
- El borrado de productos, categorías y usuarios es lógico (`is_active`), para no romper historial.
- No se implementan turnos, auditoría ni cierres de caja.
- No se implementa recuperación de contraseña, cancelación, reembolso, impuestos, envío ni pago en línea.

### Pendientes que no bloquean la sesión 02

- Confirmar que la imagen `node:26-alpine` y `nginx:1.30-alpine` estén disponibles en el registro usado por el equipo.
- Decidir si Bootstrap se sirve desde `node_modules` o desde un archivo vendorizado en `public/` (se prefiere `node_modules` + copia en build, sin CDN adicional).
- Definir el texto exacto de las instrucciones de transferencia ficticias al crear el seed.
- Definir si la vista de ticket tendrá QR real o solo el folio impreso; el QR no es requisito y no se agrega dependencia.
- Las pantallas existentes se migrarán una por una; no se reemplazan todas de golpe.

## 18. Handoff a la sesión 02

La sesión 02 puede empezar con este documento y `agents/backend/03-base-datos-backend.md`. Debe:

1. Crear `package.json` y `package-lock.json` con las dependencias acordadas.
2. Crear `Dockerfile`, `docker-compose.yml` y `nginx/default.conf`.
3. Crear `src/config/env.js`, `src/config/db.js`, `src/config/session.js` y el bootstrap de Express/EJS.
4. Crear las migraciones de las tablas de la sección 11, con restricciones e índices.
5. Crear el seed de desarrollo de la sección 14, con hashes `bcryptjs`.
6. Crear la tabla de sesiones mediante `connect-pg-simple`.
7. Implementar un healthcheck y pruebas básicas de conexión, lectura y transacción de pedido.
8. No cambiar rutas, estados, reglas de dinero, zona horaria ni métodos de pago sin avisar al orquestador.

Con esto, la sesión 01 queda cerrada y las sesiones 03 y 04 pueden planearse después de que la 02 entregue la base.
