# Agentes

`frontend/` y `backend/` contienen agentes reutilizables con las reglas necesarias para trabajar por su cuenta. `sesiones/` divide el trabajo de este proyecto en ocho entregas completas.

## Stack acordado

- Node.js 26 LTS, Express 5.x y EJS 3.x.
- PostgreSQL 16 con `pg` 8.x y migraciones con `node-pg-migrate`.
- No hay ORM seleccionado; el acceso a la base de datos se hace con `pg`.
- Bootstrap 5.3 para estilos cuando sea necesario; conservar el HTML y la apariencia existentes.
- Docker Compose con Nginx 1.30 Stable, backend `node:26-alpine` y base `postgres:16-alpine`.
- MVC con capa de servicios. Sesiones con `express-session` y `connect-pg-simple`; contraseñas con `bcryptjs`.
- Seguridad y validación con `helmet`, `express-rate-limit` y `express-validator`.

## Reglas funcionales predeterminadas para la primera versión

- **Roles:** cliente registrado consulta y gestiona sus propios pedidos; invitado compra y consulta su ticket; empleado gestiona pedidos y valida pagos; cocina avanza preparación; repartidor consulta y actualiza sus entregas asignadas; administrador/dueño tiene acceso total y gestiona personal, permisos y configuración.
- **Cuenta:** nombre, correo único normalizado, teléfono y contraseña de al menos 8 caracteres. Registro disponible para clientes. Recuperación por correo queda fuera del alcance.
- **Carrito:** se guarda en la sesión persistida en PostgreSQL durante 7 días; al iniciar sesión se conserva el carrito actual. El historial de pedidos solo pertenece a clientes registrados; los invitados consultan el pedido con un token aleatorio del ticket.
- **Pedidos:** estados `Recibido` → `En preparación`. Domicilio continúa por `Listo para despacho` → `En camino` → `Entregado`; recogida continúa por `Listo para recoger` → `Entregado`. Los cambios quedan en historial.
- **Pagos:** transferencia/depósito inicia pendiente y un empleado o administrador lo valida manualmente; terminal física se registra y valida por personal. No integrar pasarelas ni almacenar datos de tarjetas. Cancelaciones y reembolsos quedan fuera de esta versión.
- **Precios:** descuento porcentual entre 0 y 100, redondeo monetario a dos decimales y no acumulación de promociones. Si hay varias promociones válidas, usar solo la de mayor descuento. Guardar en cada pedido una copia del nombre y precio de cada producto al comprar.
- **Inventario:** existencias de productos para venta son enteros y se descuentan transaccionalmente al aceptar el pedido. Materias primas tienen cantidad, unidad y mínimo configurables; se registran aparte y no calculan automáticamente las piezas vendibles.
- **Checkout:** nombre, correo y teléfono; domicilio requiere dirección, recogida requiere sucursal y horario. No cobrar impuestos ni envío en esta versión. Los datos de pago y horarios de sucursales son configurables; los valores sembrados son ficticios.
- **Moneda y reportes:** usar locale `es-MX`, moneda `MXN` y zona horaria `America/Mexico_City`; filtros día, semana y mes. Ventas y unidades cuentan pedidos entregados; ingresos suman pagos validados de pedidos entregados; hora pico agrupa esos pedidos por hora de creación.
- **Ejecución local:** Docker Compose debe levantar Nginx, Express y PostgreSQL; URL `http://localhost:8080`; PostgreSQL sin puerto publicado. Datos y credenciales son ficticios, configurables por entorno y solo para desarrollo. Nunca usar sus valores locales en producción.
- **Defaults ficticios locales:** `POSTGRES_DB=panaderia_dev`, `POSTGRES_USER=panaderia_dev`, `POSTGRES_PASSWORD=panaderia_dev_only`, `DB_HOST=db`, `DB_PORT=5432`, `SESSION_SECRET=local_dev_session_secret`, `ADMIN_EMAIL=admin@panaderia.local`, `ADMIN_PASSWORD=panaderia_dev_only`, `DEMO_USER_PASSWORD=panaderia_dev_only`.
- **Cuentas locales de prueba:** `admin@panaderia.local`, `empleado@panaderia.local`, `cocina@panaderia.local`, `repartidor@panaderia.local` y `cliente@panaderia.local`; para todas, usar `panaderia_dev_only`. Hashear las contraseñas y crear estas cuentas solo en desarrollo.
- La sucursal de prueba se llama `Sucursal Demo`, usa dirección ficticia y horario editable lunes–sábado 08:00–20:00, domingo cerrado. Sembrar productos de ejemplo con stock 20 y mínimo 5; reutilizar nombres/precios del HTML existente cuando existan. La instrucción de transferencia dice que es simulación y no se debe transferir dinero real.

Los agentes deben usar estos defaults sin detenerse a pedir aprobación. Si el repositorio contradice una regla, resolverlo con el orquestador y documentarlo; no crear funciones de cancelación, reembolso, impuestos, costo de envío, recuperación por correo ni pago en línea.

Antes de cada sesión, revisa el repositorio y sigue las instrucciones de los agentes indicados en esa sesión. Distingue entre lo que ya existe y lo que se pide; no supongas que la demo ya tiene backend ni persistencia real.

Los agentes son autónomos y no dependen de documentos externos de contexto. Este directorio contiene sus instrucciones; el código de la aplicación se modifica en sus carpetas normales durante las sesiones de desarrollo.
