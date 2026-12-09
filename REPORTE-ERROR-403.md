# Reporte: error 403 en acciones de la aplicación

## Causa

El middleware que valida el origen de las solicitudes rechazaba los formularios
cuando el navegador enviaba `Origin: null`. Ese encabezado se observó en las
solicitudes de inicio de sesión y de carrito, por lo que las operaciones se
detenían antes de llegar a sus controladores.

## Cambios realizados

- Se agregó un token CSRF aleatorio asociado a la sesión.
- Los formularios reciben el token automáticamente desde un script incluido en
  las vistas públicas y administrativas.
- Las solicitudes con `Origin: null` solo se aceptan si incluyen el token de su
  sesión. Los orígenes externos siguen rechazándose.
- Se añadieron pruebas para el token válido, ausente o incorrecto, y para el
  rechazo de un origen externo.

## Verificación

- Inicio de sesión probado en el navegador con `Origin: null`: exitoso.
- Agregar y quitar un producto del carrito probado en el navegador: exitoso;
  el carrito terminó vacío.
- Suite completa (`npm test`): 48 aprobadas, 0 fallidas.
- Salud de Docker y endpoint `/health`: correctos.
