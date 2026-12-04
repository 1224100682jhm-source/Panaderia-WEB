# Sesión 03: acceso, roles y personal

## Objetivo

Completar el inicio y cierre de sesión, los permisos por rol y la gestión básica de las cuentas del personal.

## Necesita

La sesión 02 terminada; usa la matriz de roles y permisos predeterminada en estos agentes.

## Agentes

- `frontend/04-autenticacion.md` para acceso y estado de sesión.
- `frontend/06-crud.md` para las pantallas de cuentas del personal.
- `backend/04-autenticacion-backend.md` para credenciales y permisos.
- `backend/06-crud-backend.md` para las operaciones de cuentas acordadas.

## Reglas del proyecto

Catálogo, promociones y carrito son públicos. El cliente puede comprar como invitado o con cuenta. Aplica la matriz predeterminada: empleado gestiona pedidos/valida pagos; cocina avanza preparación; repartidor gestiona solo sus asignaciones; administrador/dueño administra todo. Contraseñas con hash; nunca guardarlas en texto plano ni confiar solo en ocultar botones.

Usa `express-session` con `connect-pg-simple` para guardar sesiones en PostgreSQL, `bcryptjs` y `express-validator`. Registro de cliente: nombre, correo único normalizado, teléfono y contraseña de mínimo 8 caracteres. Expiración autenticada de 8 horas; sesión de invitado/carrito de 7 días. No uses JWT. El administrador inicial y usuarios de prueba se crean con el seed local.

Prueba con las cuentas de desarrollo: `admin@panaderia.local`, `empleado@panaderia.local`, `cocina@panaderia.local`, `repartidor@panaderia.local` y `cliente@panaderia.local`; contraseña `panaderia_dev_only`.

## Haz esto

1. Conecta el inicio de sesión con el backend aprobado.
2. Guarda las contraseñas como hash y protege las operaciones del personal.
3. Permite cerrar sesión y rechaza accesos sin permiso.
4. Conecta la pantalla existente de personal para listar, crear, editar y desactivar cuentas, respetando los permisos aprobados.
5. Prueba acceso correcto, contraseña incorrecta, cierre de sesión y permisos.

## No hagas

- No uses JWT ni cambies la duración de sesión o la matriz de roles definida.
- No guardes contraseñas en texto plano ni las muestres en consola.
- No confíes solo en ocultar botones: el backend debe comprobar permisos.

## Terminado cuando

El acceso, cierre de sesión, permisos y acciones acordadas para las cuentas del personal funcionan desde la interfaz y el backend; las pruebas cubren acceso permitido y denegado.

## Entrega

Guarda un `entrega.md` con cómo probar cada rol, los archivos cambiados y los pendientes.
