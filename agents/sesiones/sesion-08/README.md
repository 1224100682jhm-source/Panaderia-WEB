# Sesión 08: dashboard y revisión final

## Objetivo

Conectar los indicadores acordados y comprobar que el recorrido completo funciona.

## Necesita

Las sesiones 03 a 07 terminadas.

## Agentes

- `frontend/05-dashboard.md` y `backend/05-dashboard-backend.md` para indicadores y consultas.
- `frontend/07-navegacion.md` para enlaces y navegación entre páginas.
- `frontend/09-integrador-api.md` y `backend/07-integracion-backend.md` para integrar las vistas y módulos del backend.
- `frontend/08-qa.md` para pruebas y reporte de defectos.
- `backend/08-despliegue-backend.md` para instrucciones de ejecución.

## Datos para reportes

Los reportes usan la zona `America/Mexico_City` y filtros día, semana y mes: ventas cuenta pedidos entregados; ingresos suma pagos validados de pedidos entregados; productos más vendidos suma las cantidades de sus detalles entregados; hora pico agrupa pedidos entregados por hora de creación. Auditoría y cierres de caja quedan fuera de esta versión.

La infraestructura acordada es Docker Compose con Nginx 1.30 Stable como único punto de entrada en `http://localhost:8080`, backend `node:26-alpine` y PostgreSQL `postgres:16-alpine`. Crea y prueba los archivos de Compose, Dockerfile y Nginx; PostgreSQL queda en la red interna con volumen y sin puerto publicado. Usa los defaults ficticios locales de `backend/08-despliegue-backend.md`; `.env` se ignora en Git y no contiene valores reales.

## Haz esto

1. Conecta el dashboard con ventas, ingresos, productos más vendidos y horarios de mayor actividad, usando definiciones aprobadas.
2. Deja auditoría y cierre de caja fuera de esta versión; no bloquean la entrega local.
3. Recorre los flujos de cliente, personal, cocina y entrega.
4. Prueba enlaces, permisos, validaciones y errores principales.
5. Corrige solo defectos encontrados en los módulos integrados y coordina los cambios con quien los trabajó.
6. Ejecuta `docker compose up --build`, espera healthchecks/migraciones y prueba los flujos integrados desde la URL local.
7. Deja instrucciones simples de inicio, logs y apagado sin borrar el volumen.
8. Crea/actualiza el `README.md` raíz con requisitos, URL, comando de inicio, cuentas locales de prueba y configuración de desarrollo.

Al comenzar, comprueba Docker Engine y Compose. Si faltan, instálalos si el sistema y los permisos lo permiten; de lo contrario, reporta el bloqueo concreto. No marques la app como lista sin ejecutarla de verdad.

## No hagas

- Usa las fórmulas y periodos definidos; no añadas reportes fuera de alcance.
- No agregues proveedores de nube ni servicios externos que no estén en el stack acordado.
- No cierres la sesión con errores críticos conocidos sin reportarlos.

## Terminado cuando

`docker compose up --build` funciona desde el repositorio, los flujos principales pasan las pruebas, no quedan defectos críticos/altos y otra persona puede repetir la ejecución con los defaults locales.

## Entrega

Actualiza el `README.md` raíz y guarda un `entrega.md` con pruebas ejecutadas, defectos, credenciales locales ficticias, comandos y datos comerciales que deban cambiarse antes de un uso real.
