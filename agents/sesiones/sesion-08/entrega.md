# Entrega — Sesión 08: dashboard y revisión final

## Resultado

La sesión 08 quedó terminada. El dashboard administrativo usa datos reales de
PostgreSQL, la navegación entre módulos está conectada y la aplicación se levanta
desde el repositorio con Docker Compose y Nginx en **http://localhost:8080**.

Se ejecutó la instalación desde un volumen limpio, se recorrió el flujo completo
cliente → empleado → cocina → reparto → dashboard a través de Nginx y la suite
completa terminó con **46 pruebas aprobadas y 0 fallos**. No quedan defectos
críticos ni altos conocidos.

## Cambios implementados

### Dashboard

- `GET /admin` para el rol `administrador`, con filtros `?periodo=dia`,
  `?periodo=semana` y `?periodo=mes` (día por defecto).
- Indicadores calculados en PostgreSQL, sin cifras fijas:
  - **Ventas**: pedidos con estado `entregado`.
  - **Ingresos**: suma de pagos `validated` de pedidos entregados.
  - **Unidades vendidas**: suma de cantidades de los detalles de pedidos
    entregados.
  - **Productos más vendidos**: hasta 5 productos agrupados por el nombre
    guardado en el detalle, ordenados por unidades.
  - **Hora de mayor actividad**: pedidos entregados agrupados por la hora local
    de `orders.created_at`.
- Periodos calculados con `date_trunc` en `America/Mexico_City`, con fin de rango
  exclusivo. Se usa `created_at` del pedido como referencia para ventas,
  unidades, productos y horarios; los ingresos se asocian a esos mismos pedidos
  entregados mediante sus pagos validados.
- Estados vacíos para periodos sin datos y error por sección con opción de
  reintentar, sin romper el resto del dashboard.
- Enlaces rápidos a pedidos, productos, inventario y personal.

### Navegación

- El sidebar de personal muestra **Dashboard** solo al administrador, en escritorio
  y móvil.
- La página de inicio muestra accesos directos a dashboard, pedidos, perfil,
  catálogo y carrito según el rol.
- Se conservaron las rutas y pantallas existentes de las sesiones 03 a 07.

### Infraestructura

- `docker-compose.yml` con cuatro servicios:
  - `nginx` (`nginx:1.30-alpine`), único puerto publicado: `8080:80`.
  - `backend` (`node:26-alpine`), solo `expose: 3000`.
  - `db` (`postgres:16-alpine`), sin puerto publicado, volumen `pgdata`.
  - `migrate`, que aplica migraciones y siembra solo si la base está vacía.
- Red interna `internal`, healthchecks en `db`, `backend` y `nginx`, y orden de
  arranque `db → migrate → backend → nginx`.
- `scripts/seed-if-empty.js` evita que cada reinicio borre cambios locales de
  stock o catálogo.
- `scripts/panaderia.ps1` actualizado para comprobar salud en
  `http://localhost:8080`, mostrar logs de Nginx y usar el arranque automático de
  Compose.
- `README.md` raíz actualizado con requisitos, URL, inicio, logs, apagado,
  cuentas locales, configuración de desarrollo y definiciones del dashboard.

## Pruebas ejecutadas

| Prueba | Comando / acción | Resultado |
|---|---|---|
| Instalación limpia | `docker compose down -v` y `docker compose up --build --wait` | 2 migraciones aplicadas, seed inicial correcto (5 roles, 5 cuentas, 4 categorías, 5 productos, 4 materias primas, 1 sucursal, 3 configuraciones) |
| Estado de servicios | `docker compose ps` | `db`, `backend` y `nginx` en estado `healthy`; Nginx publica `8080` |
| Salud pública | `Invoke-WebRequest http://localhost:8080/health -UseBasicParsing` | `200` con base de datos conectada y zona `America/Mexico_City` |
| Suite completa | `docker compose run --rm backend npm test` | **46 pruebas, 46 aprobadas, 0 fallos** |
| Flujo cliente | Catálogo → carrito → checkout como invitado → contacto a domicilio → pago por transferencia | Pedido `DD-20261206-0001` creado y confirmación visible |
| Flujo personal | Empleado valida pago y pasa a `en_preparacion` | Transición correcta |
| Flujo cocina | Cocina pasa a `listo_despacho` | Transición correcta |
| Flujo reparto | Empleado asigna repartidor; repartidor pasa a `en_camino` y `entregado` | Pedido entregado correctamente |
| Dashboard con datos | Pedido anterior consultado en `/admin?periodo=dia` | 1 venta, `$7.50` de ingresos, 1 unidad, `Concha de vainilla` como más vendido y hora pico 17 h |
| Dashboard vacío | `/admin` después de limpiar el pedido de prueba | Tarjetas en cero, mensaje de periodo sin pedidos y gráfica vacía |
| Periodos | `/admin?periodo=dia`, `semana`, `mes` y valor inválido | `200`; el valor inválido vuelve a día |
| Permisos | Invitado y roles cliente, empleado, cocina y repartidor en `/admin` | Invitado redirige a acceso; los demás roles reciben `403` |
| Permisos de personal | Empleado en `/admin/pedidos` | `200` |
| Navegación y errores | Catálogo, categorías, promociones, carrito, perfil y ruta inexistente | Páginas `200`; ruta inexistente `404` |
| Script de Windows | `.\scripts\panaderia.ps1 -Action health` y `-Action status` | Salud `200` y estado de servicios correcto |

Notas de la ejecución:

- El pedido de prueba consumió una unidad de stock al aceptarse. Después de
  limpiar el pedido se volvió a ejecutar el seed para dejar el entorno demo en su
  estado inicial y se repitió la suite completa.
- El pedido y las sesiones de prueba se eliminaron; la base quedó con 5 usuarios,
  5 productos con stock 20 y 0 pedidos.

## Defectos encontrados y corregidos

1. **Gráfica horaria con datos vacíos**: el servicio generaba 24 barras en cero
   aunque no hubiera pedidos entregados. Se corrigió para devolver una lista
   vacía y mostrar el estado vacío correspondiente.
2. **Flash de un solo uso con lectura repetida**: al consumir un mensaje, la
   eliminación de la sesión podía no haberse guardado antes de la siguiente
   petición, por lo que el mensaje reaparecía y hacía fallar una prueba de forma
   intermitente. Se guarda la sesión antes de continuar en
   `src/middlewares/flash.js`.
3. **Seed en cada arranque**: el seed es idempotente pero restablece stock y
   precios demo. Se añadió `scripts/seed-if-empty.js` para ejecutarlo solo cuando
   la base está vacía.

No se encontraron otros defectos en los módulos integrados.

## Fuera de alcance / limitaciones conocidas

- Auditoría y cierre de caja no se implementaron, conforme a lo acordado.
- No hay pagos en línea, proveedores externos, cancelaciones, reembolsos,
  impuestos ni envíos calculados.
- El despliegue es local y de desarrollo: HTTP sin TLS, credenciales ficticias y
  datos demo. No debe usarse así en producción.
- Los reportes usan `created_at` del pedido y pagos validados de pedidos
  entregados; no se prorratean ingresos por fecha de validación del pago.
- La zona horaria queda fija en `America/Mexico_City` por configuración.

## Credenciales locales ficticias

Contraseña para todas las cuentas: `panaderia_dev_only`.

| Correo | Rol |
|---|---|
| `admin@panaderia.local` | administrador |
| `empleado@panaderia.local` | empleado |
| `cocina@panaderia.local` | cocina |
| `repartidor@panaderia.local` | repartidor |
| `cliente@panaderia.local` | cliente |

Estas cuentas son exclusivas de desarrollo. No deben existir en un entorno real.

## Comandos de operación

```powershell
# Iniciar desde cero o reconstruir
docker compose up --build

# Iniciar en segundo plano y esperar healthchecks
docker compose up -d --build --wait

# Ver estado y salud
docker compose ps
Invoke-WebRequest http://localhost:8080/health -UseBasicParsing

# Ver logs
docker compose logs -f
docker compose logs -f backend nginx

# Ejecutar pruebas
docker compose run --rm backend npm test

# Detener conservando datos
docker compose down

# Borrar también el volumen (destructivo, solo desarrollo)
docker compose down -v
```

Menú de Windows:

```powershell
.\scripts\panaderia.ps1
```

## Datos comerciales que deben cambiarse antes de un uso real

- **Identidad del negocio**: nombre comercial, logotipo, textos, datos de
  contacto, dirección, teléfono, redes sociales y avisos legales.
- **Cuentas y seguridad**: eliminar las cuentas demo, crear el administrador real,
  usar contraseñas fuertes, definir `SESSION_SECRET` propio, cambiar
  `POSTGRES_USER`/`POSTGRES_PASSWORD`/`POSTGRES_DB` y no ejecutar el seed en
  producción.
- **Catálogo**: nombres, SKU, descripciones, imágenes, precios base, descuentos,
  stock inicial, mínimos de existencias, categorías y promociones reales.
- **Materias primas**: nombres, unidades, cantidades y mínimos reales.
- **Sucursales**: nombre, dirección, teléfono, horarios y franjas de recogida.
- **Pagos**: datos bancarios, CLABE, referencias de transferencia, instrucciones
  de depósito y disponibilidad de terminal por sucursal.
- **Operación**: horarios de atención, tiempo de preparación, reglas de entrega y
  responsables reales de cocina y reparto.
- **Infraestructura**: TLS/HTTPS, dominio, respaldos del volumen, monitoreo,
  rotación de secretos y políticas de privacidad de datos de clientes.

## Archivos principales tocados

- `src/models/Report.js`
- `src/services/ReportService.js`
- `src/controllers/AdminDashboardController.js`
- `src/routes/admin.js`
- `src/middlewares/flash.js`
- `views/admin/dashboard.ejs`
- `views/partials/staff-sidebar.ejs`
- `views/home.ejs`
- `nginx/default.conf`
- `docker-compose.yml`
- `scripts/seed-if-empty.js`
- `scripts/panaderia.ps1`
- `tests/dashboard.test.js`
- `README.md`
