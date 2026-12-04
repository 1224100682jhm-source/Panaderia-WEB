# Sesión 02: PostgreSQL y base del backend

## Objetivo

Crear la base funcional del backend, sus dependencias, esquema, migraciones y conexión a PostgreSQL para que las siguientes sesiones puedan implementar módulos.

## Necesita

La sesión 01 terminada; el stack y los defaults funcionales ya están aprobados.

## Agentes

- `backend/01-orquestador-backend.md`
- `backend/02-arquitecto-backend.md`
- `backend/03-base-datos-backend.md`

## Datos que debes considerar

Usa PostgreSQL 16 con `pg` 8.x y `node-pg-migrate`; no hay ORM seleccionado, así que usa `pg` directamente. La app corre en Node.js 26 LTS/Express 5.x y se organiza en MVC con servicios. En Docker Compose, el host de PostgreSQL será el servicio `db`, nunca `localhost`.

Implementa el modelo de tablas predeterminado descrito en `backend/03-base-datos-backend.md`, incluyendo cuentas, catálogo, inventario, pedidos/detalle, pagos, entregas, historial y promociones. Conserva precio/nombre histórico del producto y carrito en sesión PostgreSQL.

## Haz esto

1. Revisa si ya existe configuración, código o migraciones; conserva y adapta lo útil.
2. Verifica Docker Engine y Compose. Si faltan, instálalos si el sistema operativo y los permisos lo permiten; si no, registra el bloqueo con pasos concretos.
3. Crea `package.json` y `package-lock.json` con versiones estables compatibles de las dependencias acordadas y scripts `start`, `dev`, `db:migrate`, `db:seed` y `test` usando `node:test`. Ejecuta la instalación; usa Node 26 en contenedor si no está instalado en el host.
4. Implementa el esqueleto Express MVC y la configuración `pg`/`dotenv`; usa Node.js 26 del contenedor cuando no exista en el host.
5. Crea un `Dockerfile` inicial y un Compose base con `db` y `backend`: PostgreSQL con volumen/red interna y backend Node 26 Alpine, sin publicar puertos al host. La sesión 08 añadirá Nginx como única entrada de la app.
6. Crea las migraciones versionadas, la tabla de sesiones y seeds locales ficticios: roles, cuentas de prueba, sucursal, categorías y productos con stock.
7. Ejecuta las migraciones y seeds; prueba conexión, lectura y creación transaccional de un pedido.

## No hagas

- No uses MySQL.
- Usa Docker Compose y la imagen `postgres:16-alpine` de acuerdo con la configuración del proyecto.
- Usa el modelo predeterminado; elige tipos, claves e índices sencillos y no detengas la sesión por decisiones de esquema.
- No pongas contraseñas reales en el código.
- No expongas el puerto de PostgreSQL públicamente en producción; conserva los datos en un volumen y ejecuta migraciones de forma controlada.
- Conserva `package-lock.json`, verifica dependencias con Node.js 26 Alpine y permite continuar si Docker está disponible sin instalar Node globalmente.

## Terminado cuando

`package.json` y lockfile existen, las migraciones/seed funcionan, PostgreSQL conecta, hay pruebas de lectura y escritura transaccional, y las instrucciones permiten repetirlo localmente.

## Entrega

Guarda un `entrega.md` con los archivos y cambios, comandos de Compose y pruebas de conexión/escritura.
