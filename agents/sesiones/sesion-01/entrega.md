# Entrega — Sesión 01

## Estado

**Completada.** La demo, el stack y los flujos existentes quedaron revisados y documentados. La sesión 02 puede implementar el esquema, instalar dependencias y levantar PostgreSQL sin bloqueos de decisión.

No se modificaron páginas HTML, `app.js`, dependencias ni migraciones. Todo el trabajo de esta sesión es análisis, contratos y verificación estática.

### Criterios de terminado

- [x] La revisión de la demo quedó documentada.
- [x] El stack acordado se comparó con el repositorio y se anotaron diferencias.
- [x] El modelo físico predeterminado se revisó contra las páginas y flujos existentes.
- [x] La estructura MVC, las rutas Express y el esquema quedaron documentados.
- [x] La sesión 02 puede implementar sin bloqueos de decisión.
- [x] No se iniciaron sesiones posteriores.

## Archivos

| Archivo | Tipo | Contenido |
|---|---|---|
| `agents/sesiones/sesion-01/decisiones.md` | Nuevo | Decisiones, arquitectura MVC, rutas, servicios, validaciones, modelo físico, configuración y mapeo de pantallas |
| `agents/sesiones/sesion-01/verificar.mjs` | Nuevo | Verificación estática del repositorio (enlaces, formularios, stack, `localStorage`, contradicciones) |
| `agents/sesiones/sesion-01/verificacion.md` | Nuevo | Resultado completo de la verificación |
| `agents/sesiones/sesion-01/entrega.md` | Nuevo | Este resumen |

## Lo revisado

- Las 23 páginas HTML del repositorio.
- `app.js` completo: productos semilla, carrito, checkout, pedidos, perfil, login demo y panel administrativo.
- La ausencia de `package.json`, `package-lock.json`, Docker, Nginx, `src/`, `views/`, `migrations/` y `.env.example`.
- Los agentes indicados por la sesión:
  - `frontend/01-orquestador.md`
  - `frontend/02-arquitecto.md`
  - `frontend/03-ui.md`
  - `backend/01-orquestador-backend.md`
  - `backend/02-arquitecto-backend.md`
- El modelo físico predeterminado de `backend/03-base-datos-backend.md`.

## Lo que ya funciona

- Catálogo, filtros por categoría, detalle de producto y promociones.
- Carrito con cantidades, eliminación y total.
- Checkout de demostración, confirmación, ticket y perfil.
- Login demo de administrador y cliente.
- Panel administrativo con catálogo, precios, inventario, pedidos, personal y sucursales.

Todo persiste en `localStorage`; no hay backend, base de datos, sesiones de servidor ni permisos reales.

## Defaults aplicados

Se aplicaron sin pedir aprobación:

- Roles: cliente, invitado, empleado, cocina, repartidor y administrador/dueño.
- Cuenta: nombre, correo único normalizado, teléfono y contraseña de mínimo 8 caracteres.
- Carrito en sesión PostgreSQL por 7 días.
- Estados de pedido: `Recibido` → `En preparación`; domicilio `Listo para despacho` → `En camino` → `Entregado`; recogida `Listo para recoger` → `Entregado`.
- Pagos: transferencia/depósito con validación manual y terminal física solo para recogida; sin pasarelas, tarjetas en línea ni almacenamiento de tarjetas.
- Precios: descuento porcentual 0–100 %, sin acumulación, mayor descuento vigente y redondeo a dos decimales; snapshot en el detalle.
- Inventario: stock vendible entero descontado al aceptar; materias primas separadas.
- Checkout: sin impuestos ni envío.
- Moneda `MXN`, locale `es-MX`, zona `America/Mexico_City`.
- Docker Compose con Nginx 1.30, `node:26-alpine`, `postgres:16-alpine` y PostgreSQL sin puerto publicado.
- Cuentas demo `*@panaderia.local` con `panaderia_dev_only`.
- `Sucursal Demo` lunes–sábado 08:00–20:00, domingo cerrado.
- Productos de ejemplo con stock 20 y mínimo 5.
- Instrucciones de transferencia ficticias que advierten no transferir dinero real.

## Diferencias encontradas

| Tema | Repositorio | Acordado | Resolución |
|---|---|---|---|
| Backend | No existe | Express 5 + EJS 3 + `pg` | Crear en sesión 02 |
| Datos | `localStorage` | PostgreSQL 16 | Migrar en sesión 02 |
| Dependencias | Sin `package.json` ni lockfile | Stack acordado | Crear y versionar en sesión 02 |
| Estilos | Tailwind por CDN en 23 páginas | Bootstrap 5.3 | Conservar Tailwind en pantallas existentes; Bootstrap en componentes nuevos o modificados |
| Pagos | PayPal, SPEI/CLABE y efectivo | Transferencia y terminal física | Reemplazar en sesión 05 |
| Envío | `$35.00` | Sin costo de envío | Quitar de totales y vistas en sesión 05 |
| Promociones | 2x1 | Solo porcentaje 0–100 % | Sustituir por promoción porcentual en sesión 07 |
| Cancelaciones | “Cancelado” en pedidos | Fuera de alcance | Quitar del flujo y de las vistas en sesión 06 |
| Roles | Cajero, Cocina/Despacho, Administrador | empleado, cocina, repartidor, administrador | Normalizar en sesión 03/07 |
| Credenciales | `jose@gmail.com`, `admin@dulcesdelicias.com` | Cuentas `*@panaderia.local` | Reemplazar en sesión 03 |
| Registro | Botón deshabilitado | Registro de clientes | Implementar en sesión 03 |
| Sucursales | Dos sucursales de ejemplo | `Sucursal Demo` | Sembrar una y permitir CRUD en sesión 07 |
| Datos de admin | Cifras y tablas fijas | Datos reales | Reemplazar en sesiones 06–08 |

## Contratos principales

- **Arquitectura:** MVC con Services, Models `pg`, Views EJS, Controllers, Routes, Middlewares, Validators y Config. Sin ORM y sin API JSON pública en v1.
- **Rutas:** públicas de catálogo/carrito/checkout/ticket; acceso y cuenta; operación interna para empleado, cocina y reparto; administración completa; errores 403/404/500.
- **Servicios:** `AuthService`, `CatalogService`, `PricingService`, `CartService`, `CheckoutService`, `OrderService`, `PaymentService`, `InventoryService`, `UserService`, `BranchService`, `PromotionService`, `ReportService` y `SettingsService`.
- **Modelo físico:** `roles`, `users`, `categories`, `products`, `promotions`, `ingredients`, `inventory_movements`, `branches`, `orders`, `order_items`, `payments`, `deliveries`, `order_status_history`, `settings` y `session`.
- **Reglas clave:** pago y estado de pedido separados; transferencia validada antes de preparar; terminal validada antes de entregar; stock descontado al aceptar; snapshot de nombre/precio; sin impuestos, envío, cancelaciones ni reembolsos.
- **Configuración:** Docker Compose con Nginx en `http://localhost:8080`, Express interno en `3000`, PostgreSQL sin puerto publicado, sesión de 7 días y secretos por entorno.

El detalle completo está en `decisiones.md`.

## Verificación ejecutada

Comando:

```powershell
node agents/sesiones/sesion-01/verificar.mjs
```

Resultado:

- 23 páginas HTML revisadas.
- 23 enlaces/recursos locales distintos y **0 enlaces rotos**.
- Todas las páginas tienen `lang`, `charset`, `viewport` y `title`.
- 7 formularios detectados.
- Tailwind CDN en las 23 páginas.
- 7 claves de `localStorage` en `app.js`.
- 5 productos semilla: concha, baguette, pastel, pan de muerto y croissant.
- Faltan `package.json`, `package-lock.json`, Docker, `src/`, `views/`, `migrations/` y `.env.example`.
- Se detectaron las contradicciones esperadas (PayPal, CLABE/SPEI, efectivo, envío `$35`, 2x1, “cancelado”, “tarjeta en línea”, credenciales demo y “pagado”).

Resultado global: **OK**. Las contradicciones son de la demo y están asignadas a las sesiones 03–07; no bloquean la sesión 02.

## Pendientes

- Confirmar disponibilidad de las imágenes `node:26-alpine` y `nginx:1.30-alpine` en el registro del equipo.
- Definir el texto exacto de las instrucciones ficticias de transferencia al crear el seed.
- Decidir si Bootstrap se sirve desde `node_modules` o se vendoriza en `public/`.
- Definir si el ticket tendrá QR real o solo folio impreso (no es requisito).
- Migrar las pantallas una por una; no reemplazarlas todas de golpe.

## Sesiones que pueden empezar

- **Sesión 02:** sí, de inmediato. Tiene esquema, rutas, roles, configuración y defaults definidos.
- **Sesiones 03 y 04:** después de que la sesión 02 entregue la base y las migraciones.
- **Sesión 05:** después de 03 y 04.
- **Sesión 06:** después de 05.
- **Sesión 07:** después de 02 y 03.
- **Sesión 08:** después de 03 a 07.
