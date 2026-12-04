# Sesión 01: revisar y acordar la base

## Objetivo

Entender qué existe y dejar claras las decisiones necesarias antes de implementar el sistema integrado.

## Antes de empezar

Revisa las páginas HTML, `app.js` y los archivos de configuración del repositorio. La aplicación actual es una demo con HTML estático, JavaScript nativo, Tailwind por CDN y `localStorage`; no presupongas que lo descrito ya está implementado.

El producto cubre catálogo y carrito públicos, checkout como invitado o con cuenta, pedidos y ticket, preparación, entrega a domicilio o recogida, historial y administración. Usa la matriz de roles y reglas funcionales predeterminadas incluidas en los agentes; no esperes aprobación adicional.

El stack ya está decidido: Node.js 26 LTS, Express 5.x, EJS 3.x, Bootstrap 5.3, PostgreSQL 16 con `pg` 8.x, Docker Compose, Nginx 1.30 Stable y las imágenes `node:26-alpine` y `postgres:16-alpine`. La arquitectura es MVC con servicios; se usan `express-session`, `connect-pg-simple`, `bcryptjs`, `dotenv`, `helmet`, `express-rate-limit`, `express-validator` y `node-pg-migrate`. No hay ORM seleccionado: usa `pg` directamente y no agregues otro sin aprobación. Conserva `package-lock.json`.

La sesión 02 debe diseñar e implementar el esquema físico con el modelo predeterminado del agente de base de datos. El pago es por transferencia/depósito con validación manual o terminal física; se excluyen pasarelas, tarjetas en línea y almacenamiento de tarjetas. El frontend actual sí es JavaScript nativo; no instales Node solo para ejecutar `app.js`.

Las entidades conocidas son el punto de partida del esquema; sigue las tablas y reglas predeterminadas del agente de base de datos. Auditoría y cierres de caja quedan fuera de la primera versión.

## Agentes

- `frontend/01-orquestador.md` para coordinar la sesión.
- `frontend/02-arquitecto.md` para contratos y estructura de la interfaz.
- `frontend/03-ui.md` para registrar la guía visual existente, sin rehacer pantallas.
- `backend/01-orquestador-backend.md` para coordinar el backend.
- `backend/02-arquitecto-backend.md` para proponer contratos y estructura MVC de Express.

## Haz esto

1. Separa en una lista lo que ya funciona, los requisitos acordados y lo que falta.
2. Compara el stack acordado con los archivos del repositorio y anota diferencias o versiones incompatibles.
3. Revisa el modelo físico predeterminado del agente de datos y verifica que cubra las páginas y flujos existentes; no bloquees la implementación para pedir aprobación.
4. Documenta la estructura MVC, rutas Express y esquema que se usarán; no esperes aprobación para los defaults ya definidos.

## No hagas

- No reemplaces las páginas HTML.
- No instales dependencias ni elijas por tu cuenta tecnologías que no estén confirmadas.
- No crees ni apliques migraciones.

## Terminado cuando

La revisión de la demo, el stack y los flujos existentes está documentada; la sesión 02 puede implementar el esquema, instalar dependencias y levantar PostgreSQL sin bloqueos de decisión.

## Entrega

Guarda un `entrega.md` con lo revisado, los defaults aplicados, las diferencias del repositorio y qué sesiones pueden empezar.
