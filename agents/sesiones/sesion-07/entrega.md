# Entrega — Sesión 07: catálogo, precios e inventario

## Estado

**Completada.** El rol `administrador` puede crear, editar y desactivar
productos y categorías; ajustar precios y descuentos; administrar promociones
con vigencia; y controlar materias primas con movimientos auditados. El catálogo
público refleja el estado y las existencias actualizadas.

No se inició la sesión 08.

## Pantallas y rutas

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| GET | `/admin/productos` | Administrador | Lista con búsqueda, categoría, estado, existencias, precio final y paginación |
| POST | `/admin/productos` | Administrador | Crea un producto con SKU único y datos validados |
| POST | `/admin/productos/:id` | Administrador | Edita nombre, categoría, precio, descuento, existencias y mínimo |
| POST | `/admin/productos/:id/estado` | Administrador | Activa o desactiva el producto sin borrarlo |
| GET | `/admin/categorias` | Administrador | Lista con búsqueda, estado y conteo de productos |
| POST | `/admin/categorias` | Administrador | Crea una categoría con nombre único |
| POST | `/admin/categorias/:id` | Administrador | Edita nombre y descripción |
| POST | `/admin/categorias/:id/estado` | Administrador | Activa o desactiva la categoría |
| GET | `/admin/precios` | Administrador | Lista de precios y resumen de promociones |
| POST | `/admin/precios/:id` | Administrador | Actualiza precio base y descuento propio |
| GET | `/admin/promociones` | Administrador | Lista con búsqueda, estado, objetivo y vigencia |
| POST | `/admin/promociones` | Administrador | Crea una promoción por producto o categoría |
| POST | `/admin/promociones/:id` | Administrador | Edita nombre, descuento, objetivo y fechas |
| POST | `/admin/promociones/:id/estado` | Administrador | Activa o pausa la promoción |
| GET | `/admin/inventario` | Administrador | Materias primas, alertas, movimientos recientes y resumen |
| POST | `/admin/inventario` | Administrador | Crea una materia prima con cantidad inicial y mínimo |
| POST | `/admin/inventario/:id` | Administrador | Edita nombre, unidad y mínimo |
| POST | `/admin/inventario/:id/estado` | Administrador | Activa o desactiva la materia prima |
| POST | `/admin/inventario/movimientos` | Administrador | Registra entrada, salida, merma o ajuste |

La navegación lateral del panel incorpora Productos, Categorías, Precios,
Promociones e Inventario. Las pantallas mantienen el estilo Tailwind de las
sesiones anteriores, con estados vacíos, filtros, mensajes flash, confirmaciones
y diseño adaptable.

## Casos comprobados

| Caso | Resultado |
|---|---|
| Invitado abre `/admin/productos` | Redirige a `/iniciar-sesion` con `returnTo` |
| Empleado abre una ruta de catálogo o inventario | `403`; no hay acciones disponibles |
| Administrador abre las cinco pantallas | `200` en todas |
| Crear categoría con nombre único | Se guarda y aparece en la lista |
| Repetir el nombre con otra capitalización | `409` con mensaje de nombre duplicado |
| Nombre de categoría demasiado corto | `400` y el formulario conserva los datos |
| Crear producto con SKU único | Se guarda con precio, descuento y stock |
| Repetir el SKU | `409` con mensaje de SKU duplicado |
| Descuento de producto mayor a 100 % | `400` |
| Editar producto a stock 0 | El catálogo público muestra `AGOTADO` |
| Intentar agregar un producto agotado al carrito | Se rechaza con aviso y no se agrega |
| Restaurar existencias | El producto vuelve a mostrarse `DISPONIBLE` |
| Actualizar precio base y descuento propio | Persisten en PostgreSQL y cambian el precio final |
| Descuento de precio mayor a 100 % | `400` |
| Crear promoción vigente para un producto | Se guarda y aparece en la lista |
| Producto con 15 % propio y promoción de 40 % | El precio final usa 40 %, sin acumular |
| Promoción con fin anterior al inicio | `400` con mensaje de fechas |
| Crear materia prima con cantidad y mínimo | Se guarda y genera una entrada inicial |
| Registrar salida de 1.5 kg | La existencia baja de 10 a 8.5 kg y queda el movimiento |
| Salida mayor a la existencia | `409` con la cantidad disponible |
| Ajustar la existencia a 1 kg | Se guarda el movimiento y la alerta de bajo mínimo aparece |
| Cantidad inicial negativa | `400` sin crear la materia prima |
| Desactivar una materia prima y registrar movimiento | `409`; primero debe activarse |
| Desactivar un producto | Deja de aparecer en el catálogo y su detalle responde `404`; el registro permanece en la base |

## Permisos aplicados

| Rol | Puede |
|---|---|
| Administrador | Gestionar productos, categorías, precios, promociones e inventario |
| Empleado | Sin acceso a la administración de catálogo e inventario; conserva pedidos y pagos |
| Cocina / repartidor | Sin acceso al módulo |
| Cliente / invitado | Solo consulta el catálogo, las categorías y las promociones públicas; sin acceso al panel |

Todas las rutas usan `requireRole('administrador')`. La ocultación de enlaces en
EJS no sustituye la comprobación del backend. Las validaciones de entrada usan
`express-validator` y las reglas de negocio se repiten en los servicios.

## Decisiones aplicadas

- **Sin migraciones nuevas:** se usaron las tablas existentes `categories`,
  `products`, `promotions`, `ingredients` e `inventory_movements`.
- **Baja lógica:** productos, categorías y materias primas se desactivan en lugar
  de eliminarse para no perder historial ni referencias de pedidos.
- **Disponibilidad pública:** un producto se considera disponible si está activo,
  su categoría está activa y `stock > 0`. Un producto activo sin existencias se
  muestra como `AGOTADO` y el carrito lo rechaza.
- **Precios:** se conserva `PricingService` como regla única. El precio final usa
  el mayor descuento válido entre el descuento propio y la mejor promoción
  vigente, sin acumulación, redondeado a dos decimales.
- **Promociones:** cada promoción apunta exactamente a un producto o a una
  categoría, con `starts_at < ends_at`. Pausar una promoción no borra su historial.
- **Inventario independiente:** las materias primas tienen cantidad, unidad y
  mínimo configurables y no se derivan recetas ni se mezclan con el stock de
  productos vendibles. Todo cambio de cantidad genera un renglón en
  `inventory_movements` con cantidad anterior, resultante, motivo, usuario y
  fecha.
- **Tipos de movimiento:** `entrada` suma; `salida` y `merma` restan y no pueden
  superar la existencia; `ajuste` fija la nueva existencia. No se inventaron
  tipos adicionales.
- **Alertas:** se muestran en `/admin/inventario` los insumos bajo mínimo o
  agotados y los productos vendibles bajo mínimo. No se agregaron notificaciones
  externas ni correos.
- **Alcance respetado:** no se agregaron cancelaciones, reembolsos, impuestos,
  envíos, pagos en línea ni recetas. La sesión 08 queda pendiente.

## Archivos cambiados

### Nuevos

| Archivo | Contenido |
|---|---|
| `src/models/Ingredient.js` | Consultas, resumen, creación, edición, estado y actualización de cantidad |
| `src/models/InventoryMovement.js` | Registro y consulta reciente de movimientos con usuario |
| `src/services/AdminCatalogService.js` | Reglas de productos, categorías, precios y promociones |
| `src/services/InventoryService.js` | Reglas de materias primas, movimientos y alertas |
| `src/validators/catalog.js` | Validaciones de producto, categoría, precio, promoción e inventario |
| `src/controllers/AdminProductController.js` | Lista, alta, edición y estado de productos |
| `src/controllers/AdminCategoryController.js` | Lista, alta, edición y estado de categorías |
| `src/controllers/AdminPriceController.js` | Lista y actualización de precios |
| `src/controllers/AdminPromotionController.js` | Lista, alta, edición y estado de promociones |
| `src/controllers/AdminInventoryController.js` | Lista, alta, edición, estado y movimientos de materias primas |
| `src/routes/admin-catalog.js` | Rutas protegidas del módulo |
| `src/utils/quantities.js` | Redondeo y formato de cantidades con tres decimales |
| `views/admin/products.ejs` | Lista, filtros, formulario y acciones de productos |
| `views/admin/categories.ejs` | Lista, filtros, formulario y acciones de categorías |
| `views/admin/prices.ejs` | Lista de precios y resumen de promociones |
| `views/admin/promotions.ejs` | Lista, filtros, formulario y acciones de promociones |
| `views/admin/inventory.ejs` | Resumen, alertas, materias primas, formularios e historial |
| `tests/admin-catalog.test.js` | Pruebas de permisos, validaciones, disponibilidad, precios, promociones e inventario |

### Modificados

| Archivo | Cambio |
|---|---|
| `src/models/Product.js` | Lista interna, filtros, baja lógica, precios, existencias bajas y validación de categoría activa |
| `src/models/Category.js` | Lista administrativa, búsqueda, unicidad, alta, edición y estado |
| `src/models/Promotion.js` | Lista administrativa, objetivo, vigencias, alta, edición y estado |
| `src/services/PricingService.js` | Estado de categoría, stock bajo y disponibilidad compuesta |
| `src/utils/dates.js` | Conversión de fechas al formato `datetime-local` |
| `src/routes/index.js` | Montaje de las rutas de catálogo e inventario |
| `views/partials/staff-sidebar.ejs` | Enlaces de catálogo e inventario para administrador |
| `views/admin/personal.ejs` | Reutiliza la navegación lateral compartida |
| `README.md` | Rutas, reglas y alcance de la sesión 07 |

## Verificaciones ejecutadas

Entorno:

- Docker Engine `29.10.1`.
- Backend `node:26-alpine`.
- PostgreSQL 16 Alpine.

Comandos:

```powershell
docker compose build backend
docker compose run --rm backend npm test
```

Resultado final:

```text
tests 42
pass 42
fail 0
```

Las 42 pruebas incluyen las 36 existentes de acceso, personal, catálogo,
carrito, checkout, base de datos y operación de pedidos, más 6 nuevas de la
sesión 07:

- Permisos de administrador, empleado e invitado en las cinco pantallas.
- Alta de categorías con nombre único y validación de longitud.
- Alta y edición de productos, duplicado de SKU, descuento inválido y reflejo de
  `DISPONIBLE` / `AGOTADO` en el catálogo público.
- Actualización de precios y promociones sin acumulación, con validación de
  fechas.
- Inventario con entrada inicial, salida, ajuste, mínimo, alerta de bajo stock,
  cantidad inválida, salida insuficiente y materia prima inactiva.
- Baja lógica de producto: desaparece del catálogo, su detalle responde `404` y
  el registro sigue en la base.

## Pendientes fuera de esta sesión

- Dashboard y revisión final de la sesión 08.
- Notificaciones externas de bajo stock (correo o mensajería).
- Recetas que descuenten materias primas automáticamente al vender productos.
- Cancelaciones, reembolsos, impuestos, envíos y pagos en línea, fuera del
  alcance acordado.
