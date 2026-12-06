# Entrega — Sesión 03: acceso, roles y personal

## Estado

**Completada.** El inicio y cierre de sesión, el registro de clientes, la
autorización por rol y la gestión de cuentas del personal funcionan desde EJS y
el backend. Las pruebas cubren acceso permitido, acceso denegado, credenciales
incorrectas, cierre de sesión, registro, persistencia de la sesión, cuentas
desactivadas y CRUD de personal.

No se iniciaron las sesiones 04 a 08. Las pantallas públicas de catálogo,
carrito, checkout y operación de pedidos siguen pendientes en sus sesiones.

## Archivos cambiados

### Modificados

| Archivo | Cambio |
|---|---|
| `src/app.js` | Carga de `flash`, usuario de sesión, verificación de origen y locales de rol |
| `src/config/env.js` | Duración de sesión autenticada de 8 horas separada de la de invitado |
| `src/config/session.js` | Cookie `secure` en producción y duración base de 7 días |
| `src/middlewares/errors.js` | Respuestas 401/403/404/500 y vista de sin permiso |
| `src/routes/index.js` | Montaje de rutas de acceso y administración de personal |
| `views/home.ejs` | Estado de sesión, rol actual y accesos según permisos |
| `README.md` | Rutas, sesión, roles y estructura de la etapa 03 |

### Nuevos

| Archivo | Contenido |
|---|---|
| `src/controllers/AuthController.js` | Login, logout, registro y errores de credenciales |
| `src/controllers/AccountController.js` | Perfil mínimo del cliente autenticado |
| `src/controllers/AdminUserController.js` | Lista, creación, edición y activación/desactivación |
| `src/services/AuthService.js` | Autenticación y registro con `bcryptjs` |
| `src/services/UserService.js` | Reglas de negocio de cuentas del personal |
| `src/models/User.js` | Consultas parametrizadas de usuarios y personal |
| `src/models/Role.js` | Roles disponibles para el personal |
| `src/middlewares/auth.js` | Carga del usuario, `requireAuth` y `requireRole` |
| `src/middlewares/flash.js` | Mensajes de éxito y error entre redirecciones |
| `src/middlewares/origin.js` | Verificación de `Origin`/`Referer` en métodos de cambio |
| `src/middlewares/rateLimit.js` | Límites de intentos de acceso y registro |
| `src/validators/auth.js` | Validación de login y registro con `express-validator` |
| `src/validators/users.js` | Validación de creación y edición de personal |
| `src/utils/errors.js` | Error de aplicación con código y estado HTTP |
| `src/utils/normalize.js` | Normalización de texto, correo, teléfono y `returnTo` |
| `src/utils/permissions.js` | Matriz de roles y roles válidos del personal |
| `src/utils/session.js` | Regeneración de sesión, guardado y cierre |
| `src/utils/user.js` | Conversión de filas a usuario público sin hash |
| `src/utils/validation.js` | Agrupación de errores por campo |
| `src/routes/auth.js` | Rutas de acceso, registro y perfil |
| `src/routes/admin.js` | Rutas de gestión de personal |
| `views/auth/login.ejs` | Formulario de acceso con error único y carga |
| `views/auth/register.ejs` | Registro de cliente con validación por campo |
| `views/account/profile.ejs` | Perfil propio del cliente |
| `views/admin/personal.ejs` | Pantalla de personal con búsqueda, filtros, paginación y formulario |
| `views/partials/public-header.ejs` | Navegación pública y estado de sesión |
| `views/partials/flash.ejs` | Avisos reutilizables |
| `views/errors/403.ejs` | Pantalla de sin permiso |
| `views/errors/429.ejs` | Pantalla de demasiados intentos |
| `public/js/auth.js` | Mostrar/ocultar contraseña y bloqueo de doble envío |
| `public/js/confirm.js` | Confirmación antes de activar/desactivar |
| `tests/auth.test.js` | Pruebas de integración de acceso, roles y personal |

## Rutas implementadas

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| GET | `/iniciar-sesion` | Público | Formulario de acceso |
| POST | `/iniciar-sesion` | Público, con límite de intentos | Sesión nueva o error genérico |
| POST | `/cerrar-sesion` | Autenticado | Destruye la sesión y vuelve a `/` |
| GET | `/crear-cuenta` | Público | Formulario de registro |
| POST | `/crear-cuenta` | Público, con límite de intentos | Crea cliente e inicia sesión |
| GET | `/mi-perfil` | Cliente | Perfil propio |
| GET | `/admin/personal` | Administrador | Lista, búsqueda, filtros y paginación |
| POST | `/admin/personal` | Administrador | Crea cuenta del personal |
| POST | `/admin/personal/:id` | Administrador | Edita cuenta del personal |
| POST | `/admin/personal/:id/estado` | Administrador | Activa o desactiva sin borrar |

## Cómo probar cada rol

Las cuentas locales son las del seed de la sesión 02 y usan la contraseña
`panaderia_dev_only`:

| Rol | Correo | Qué comprobar |
|---|---|---|
| Administrador | `admin@panaderia.local` | Accede a `/admin/personal`, ve la lista del personal y puede crear, editar y desactivar |
| Empleado | `empleado@panaderia.local` | Inicia sesión y recibe 403 al abrir `/admin/personal` |
| Cocina | `cocina@panaderia.local` | Inicia sesión y recibe 403 al abrir `/admin/personal` |
| Repartidor | `repartidor@panaderia.local` | Inicia sesión y recibe 403 al abrir `/admin/personal` |
| Cliente | `cliente@panaderia.local` | Inicia sesión, entra a `/mi-perfil` y recibe 403 en `/admin/personal` |
| Invitado | — | `/admin/personal` redirige a `/iniciar-sesion?returnTo=...` |

Flujos recomendados:

1. Abrir `/iniciar-sesion` e intentar con una contraseña incorrecta: debe verse
   solo `Correo o contraseña incorrectos.`
2. Entrar con cada cuenta y comprobar que `/` muestra el nombre y rol correctos.
3. Entrar con el administrador, crear una cuenta de personal, editarla,
   buscarla y desactivarla. Al desactivarla, su sesión activa deja de servir.
4. Cerrar sesión y comprobar que las rutas internas vuelven a redirigir al
   acceso.
5. Crear una cuenta nueva desde `/crear-cuenta`; debe entrar a `/mi-perfil` y
   guardar correo en minúsculas, teléfono solo con dígitos y contraseña hasheada.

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
✔ PostgreSQL conecta y el seed contiene roles, catálogo y sucursal
✔ Crea un pedido, detalle, pago e historial en una transacción reversible

tests 9
pass 9
fail 0
```

Prueba en vivo con el backend levantado:

```text
GET /iniciar-sesion        200  formulario presente, sin credenciales demo
GET /                      200  estado público
POST login admin           302  cookie de sesión emitida
GET /admin/personal admin  200  listado del personal, sin clientes
GET /admin/personal empleado 403 sin permiso
POST login incorrecto      401  mensaje genérico
POST logout                302  redirección a /
```

La prueba de sesión consultó la tabla `session` de PostgreSQL y confirmó que el
usuario y el rol quedan persistidos, con `originalMaxAge` de 8 horas.

Limpieza: al terminar las pruebas, la consulta de cuentas temporales devolvió
`0` y las cinco cuentas demo quedaron activas.

## Decisiones aplicadas

- **Sesión:** 8 horas autenticada y 7 días como invitado/carrito. Se regenera el
  identificador al autenticar y se conserva `req.session.cart` si existe.
- **Contraseñas:** `bcryptjs` con costo 12. No se guardan, muestran ni registran
  en texto plano.
- **Autorización:** se comprueba en el backend con `requireRole`. Ocultar botones
  es solo una ayuda visual.
- **Desactivación:** las cuentas no se borran. El middleware vuelve a consultar
  al usuario en cada solicitud, por lo que una cuenta desactivada pierde su
  sesión activa de inmediato.
- **Protección del administrador:** no se permite desactivar la propia cuenta ni
  cambiar el propio rol; tampoco se puede dejar el sistema sin administradores
  activos.
- **Registro:** se conservaron los cuatro campos acordados y se añadió
  `password_confirm` para coincidir con el contrato de la sesión 01 y con la
  pantalla existente. Nombre de 2–100 caracteres y teléfono de 8–15 dígitos,
  conforme a la tabla del agente de autenticación de esta sesión.
- **Personal:** la pantalla lista solo roles internos (`administrador`,
  `empleado`, `cocina`, `repartidor`). Los clientes registrados no aparecen en
  ese módulo.
- **CSRF:** sin librería adicional, se verifica `Origin`/`Referer` en métodos de
  cambio y se usa `SameSite=Lax`.
- **Límites:** acceso `60` intentos cada 15 minutos en desarrollo (`10` en
  producción); registro `30` por hora en desarrollo (`5` en producción).

## Pendientes

- Nginx y la entrada `http://localhost:8080` corresponden a la sesión 08.
- Catálogo público y carrito corresponden a la sesión 04; la conservación del
  carrito ya está preparada, pero aún no existe la ruta que lo alimente.
- Checkout y creación de pedidos corresponden a la sesión 05.
- Operación de pedidos, preparación, entrega y validación de pagos corresponden
  a la sesión 06.
- Administración de productos e inventario corresponde a la sesión 07.
- Dashboard, reportes y endurecimiento final de CSP/HTTPS corresponden a la
  sesión 08.
- La recuperación de contraseña por correo sigue fuera de alcance, igual que
  cancelaciones, reembolsos, impuestos, envío y pagos en línea.
- La matriz de roles es fija y se muestra mediante permisos, no como editor de
  permisos personalizados.
