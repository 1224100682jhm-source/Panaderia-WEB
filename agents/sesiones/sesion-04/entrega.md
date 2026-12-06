# Entrega — Sesión 04: catálogo público y carrito

## Estado

**Completada.** El catálogo, las categorías, las promociones, el detalle de
producto y el carrito público funcionan desde EJS y PostgreSQL. El carrito se
guarda en la sesión de PostgreSQL durante 7 días y vuelve a comprobar el stock
cada vez que se consulta.

No se iniciaron las sesiones 05 a 08. El checkout, la creación de pedidos, la
operación de pedidos, la administración de productos y el endurecimiento final
siguen pendientes en sus sesiones.

## Pantallas y operaciones probadas

### Pantallas

| Pantalla | Ruta | Estado comprobado |
|---|---|---|
| Catálogo | `/catalogo` | Productos activos, precio final, descuento, filtro por categoría y búsqueda |
| Categorías | `/categorias` | Categorías activas, conteo de productos y productos por categoría |
| Promociones | `/promociones` | Promociones vigentes, porcentaje, vigencia y destino |
| Detalle de producto | `/producto/:id` | Precio final, precio base, SKU, existencia y botón de compra |
| Carrito vacío | `/carrito` | Mensaje de carrito vacío, total en cero y acceso al catálogo |
| Carrito disponible | `/carrito` | Líneas, cantidades, subtotal, descuento y total |
| Carrito con agotado | `/carrito` | Línea marcada como agotada, sin total y opción de quitar |

### Operaciones

| Operación | Ruta | Resultado comprobado |
|---|---|---|
| Agregar producto | `POST /carrito/items` | Valida stock, guarda en sesión y redirige a `returnTo` |
| Cambiar cantidad | `POST /carrito/items/:productId` | Revalida stock y actualiza la línea |
| Quitar producto | `POST /carrito/items/:productId/eliminar` | Elimina la línea y refresca totales |
| Consultar carrito | `GET /carrito` | Revalida stock, ajusta cantidades y retira productos inactivos |

Estados verificados explícitamente:

- **Vacío:** el carrito sin líneas muestra `Tu carrito está vacío.` y un total
  de `$0.00`.
- **Disponible:** la concha de vainilla se agrega, muestra su cantidad y el
  total con la promoción del 50 % (`$7.50` por unidad, `$15.00` por dos).
- **Agotado:** el producto con `stock = 0` se muestra como `AGOTADO`, no tiene
  botón de compra y el backend rechaza el intento de agregarlo.

## Archivos cambiados

### Modificados

| Archivo | Cambio |
|---|---|
| `src/app.js` | Locales de formato (`formatMoney`, `formatPercent`, `formatDate`) y contador del carrito para la cabecera |
| `src/routes/index.js` | Montaje de las rutas públicas antes de acceso y administración |
| `views/partials/public-header.ejs` | Navegación a catálogo, categorías, promociones y carrito con contador |
| `views/home.ejs` | Accesos al catálogo, categorías, promociones y carrito sin romper el estado de sesión |
| `seeds/dev.js` | Descripción de la promoción demo alineada al descuento porcentual, sin referencia a 2x1 |
| `README.md` | Rutas, reglas y pruebas de la etapa 04 |

### Nuevos

| Archivo | Contenido |
|---|---|
| `src/models/Product.js` | Consultas parametrizadas de productos y mejor promoción vigente |
| `src/models/Category.js` | Categorías activas con conteo de productos y existencias |
| `src/models/Promotion.js` | Promociones vigentes con su producto o categoría |
| `src/services/PricingService.js` | Precio final con el mayor descuento válido y redondeo a dos decimales |
| `src/services/CatalogService.js` | Catálogo, categorías, promociones y detalle de producto |
| `src/services/CartService.js` | Alta, cambio, baja, consulta, revalidación de stock y totales |
| `src/controllers/ProductController.js` | Catálogo y detalle de producto |
| `src/controllers/CategoryController.js` | Pantalla de categorías |
| `src/controllers/PromotionController.js` | Pantalla de promociones |
| `src/controllers/CartController.js` | Carrito y acciones con mensajes flash |
| `src/validators/cart.js` | Validación de `productId` y `quantity` con `express-validator` |
| `src/routes/public.js` | Rutas públicas de catálogo y carrito |
| `src/utils/money.js` | Redondeo y formatos de moneda y porcentaje en `es-MX` |
| `src/utils/dates.js` | Formato de fechas de vigencia |
| `views/public/catalog.ejs` | Catálogo con filtros, búsqueda, estados y tarjetas |
| `views/public/categories.ejs` | Categorías y productos filtrados |
| `views/public/promotions.ejs` | Promociones vigentes |
| `views/public/product-detail.ejs` | Detalle con precio final y disponibilidad |
| `views/checkout/cart.ejs` | Carrito con cantidades, totales y estados |
| `views/partials/product-card.ejs` | Tarjeta reutilizable de producto |
| `tests/catalog-cart.test.js` | Pruebas de integración de catálogo, precios, carrito y sesión |

Las pantallas HTML estáticas de la raíz (`tienda-catalogo.html`,
`checkout-carrito.html`, `tienda-categorias.html`, `tienda-promociones.html`,
`tienda-producto-detalle.html`) se conservaron sin cambios.

## Rutas implementadas

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| GET | `/catalogo` | Público | Productos activos con filtro `?categoria=` y búsqueda `?q=` |
| GET | `/categorias` | Público | Categorías activas y productos por categoría |
| GET | `/promociones` | Público | Promociones porcentuales vigentes |
| GET | `/producto/:id` | Público | Detalle con precio final y existencias reales |
| GET | `/carrito` | Público | Carrito de la sesión con totales |
| POST | `/carrito/items` | Público | Agrega un producto |
| POST | `/carrito/items/:productId` | Público | Cambia la cantidad |
| POST | `/carrito/items/:productId/eliminar` | Público | Quita el producto |

## Cómo probar

1. Abrir `/catalogo`: deben aparecer cinco productos activos. La concha de
   vainilla muestra `$7.50`, `$15.00` tachado y `-50%`.
2. Abrir `/categorias` y filtrar por `Pan dulce`: deben aparecer solo productos
   de esa categoría.
3. Abrir `/promociones`: debe listarse `Mitad de precio en concha` con 50 % y
   enlace al producto.
4. Entrar a `/producto/1`: debe mostrar existencia, precio final y el formulario
   de cantidad limitado por el stock.
5. Agregar dos conchas al carrito: `/carrito` debe mostrar `2 unidades`, subtotal
   `$30.00`, descuento `$15.00` y total `$15.00`.
6. Cambiar la cantidad a 3 y actualizar: total `$22.50`.
7. Quitar el producto: debe verse `Tu carrito está vacío.` y `$0.00`.
8. Poner el stock de un producto en cero (por ejemplo con
   `UPDATE products SET stock = 0 WHERE sku = 'PS-004'`): el catálogo y el
   detalle lo muestran como agotado y el backend rechaza agregarlo.
9. Con un producto ya en el carrito, bajar su stock: al abrir `/carrito` la
   cantidad se ajusta y se avisa; con stock cero la línea queda como agotada y
   se excluye de los totales.

## Verificaciones ejecutadas

Entorno:

- Docker Engine `29.9.3` y Docker Compose `v5.7.0`.
- Backend `node:26-alpine` y PostgreSQL 16 Alpine, ambos `healthy`.

Pruebas automatizadas:

```powershell
docker compose build backend
docker compose run --rm backend npm test
```

Resultado:

```text
✔ Cada rol inicia sesión, conserva la sesión y solo entra donde puede
✔ Sin sesión, las rutas internas redirigen al acceso y respetan returnTo
✔ Credenciales incorrectas y cuentas inexistentes usan un solo mensaje
✔ El cierre de sesión elimina la sesión y vuelve al estado público
✔ El registro de cliente guarda hash y normaliza los datos
✔ El administrador lista, crea, edita y desactiva cuentas del personal
✔ La sesión autenticada queda persistida en PostgreSQL
✔ El catálogo público muestra productos, precios y disponibilidad desde PostgreSQL
✔ Las categorías y promociones públicas se alimentan de la base de datos
✔ El carrito vacío se muestra sin líneas y con total en cero
✔ Agregar, cambiar cantidad y quitar productos actualiza el carrito y los totales
✔ El carrito rechaza cantidades inválidas, productos inexistentes y excesos de stock
✔ El carrito vuelve a comprobar el stock y ajusta o marca productos agotados
✔ Los productos agotados se muestran como agotados y no se pueden agregar
✔ El carrito queda guardado en la sesión PostgreSQL por 7 días
✔ Al iniciar sesión se conserva el carrito del invitado
✔ Los productos desactivados se retiran del carrito al consultarlo
✔ El precio final usa solo el mayor descuento válido y redondea a dos decimales
✔ PostgreSQL conecta y el seed contiene roles, catálogo y sucursal
✔ Crea un pedido, detalle, pago e historial en una transacción reversible

tests 20
pass 20
fail 0
```

Prueba en vivo con el backend levantado:

```text
GET /catalogo              200  5 productos, promoción 50 % y precio $7.50
GET /categorias            200  pantalla completa
GET /promociones           200  promoción vigente
GET /producto/1            200  detalle con existencia
GET /carrito               200  carrito vacío
POST /carrito/items        302  cookie de sesión emitida
GET /carrito (2 conchas)   200  2 unidades y total $15.00
POST quitar producto       302  redirección a /carrito
GET /producto/999999       404  producto no encontrado
```

La prueba de sesión consultó la tabla `session` de PostgreSQL y confirmó que
`req.session.cart` contiene `[{ productId, quantity }]`, que la cookie dura
7 días (`originalMaxAge = 604800000`) y que no existe una tabla de carrito.

Limpieza: las pruebas restauran el stock del seed (`20`) y eliminan las sesiones
temporales que crearon.

## Decisiones aplicadas

- **Precio final:** se toma el mayor descuento entre el descuento propio del
  producto y la mejor promoción vigente de producto o categoría. Nunca se
  acumulan; el resultado se limita a 0–100 % y se redondea a dos decimales.
- **Promociones vigentes:** se filtran por `is_active = true` y por
  `now() BETWEEN starts_at AND ends_at`. Las promociones de producto exigen que
  el producto siga activo y con existencia; las de categoría exigen categoría
  activa.
- **Disponibilidad:** un producto es comprable solo si `is_active = true` y
  `stock > 0`. Los agotados siguen visibles en el catálogo como `AGOTADO`, pero
  sin botón de compra y con rechazo en backend.
- **Carrito:** se guarda únicamente en `req.session.cart` dentro de la tabla
  `session` de PostgreSQL, con la duración de invitado de 7 días. No se creó
  tabla de carrito ni almacenamiento alternativo.
- **Revalidación:** al consultar el carrito se vuelven a leer los productos. Si
  el stock bajó, la cantidad se ajusta y se avisa; si llegó a cero, la línea se
  marca como agotada y no suma al total; si el producto se desactivó o eliminó,
  la línea se retira con aviso.
- **Totales:** `baseSubtotal` suma precios base, `discountTotal` suma descuentos
  y `total = baseSubtotal - discountTotal`. No se incluyen impuestos ni envío.
- **Validación:** `express-validator` valida `productId` entero positivo y
  `quantity` entero entre 1 y 9999; el stock real se valida en el Service con
  mensajes claros y flash.
- **Navegación:** la cabecera muestra el contador del carrito y los accesos
  públicos; el estado de sesión de la etapa 03 se conserva.
- **Checkout:** el botón `Proceder al checkout` se muestra deshabilitado porque
  pertenece a la sesión 05.

## Pendientes

- Checkout, creación de pedidos y descuento de stock al aceptar el pedido
  corresponden a la sesión 05.
- Operación de pedidos, preparación, entrega y validación de pagos corresponden
  a la sesión 06.
- Administración de productos, categorías, promociones e inventario corresponde
  a la sesión 07.
- Dashboard, reportes y endurecimiento final de CSP/HTTPS corresponden a la
  sesión 08.
- La recuperación de contraseña por correo, cancelaciones, reembolsos,
  impuestos, envío y pagos en línea siguen fuera de alcance.
