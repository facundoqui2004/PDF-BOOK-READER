# Validación final de Folio

**OK local**: probado el 16/12/2026 con Chrome sobre el build de producción en localhost, con la CSP de `vercel.json`.
**Simulado**: probado igual, pero con respuestas de Google simuladas. Falta repetirlo con una cuenta real.
**Pendiente**: solo se puede probar con credenciales reales o en el sitio publicado.

| # | Chequeo | Estado |
| --- | --- | --- |
| 1 | Inicio sin login: muestra nombre, logo, qué hace Folio y links a Privacidad y Términos | OK local |
| 2 | Nombre y logo de la pantalla de inicio iguales a los de Google Cloud (Branding) | Pendiente |
| 3 | Login con una cuenta que NO está en la lista de usuarios de prueba (requiere la app "En producción"; esperado: puede entrar. En "Prueba", Google la bloquea) | Pendiente |
| 4 | Login con cuenta de prueba: la pantalla de consentimiento pide solo los permisos esperados (openid, email, perfil, drive.file) | Pendiente |
| 5 | Abrir un PDF desde Drive con Google Picker | Simulado |
| 6 | Leer el PDF y subrayar con una etiqueta | OK local (leer y subrayar un PDF importado desde el equipo) |
| 7 | Sincronizar y verificar que el progreso y subrayados llegan a Drive | Simulado (PDF, portadas e índice llegan a la carpeta) |
| 8 | Abrir la biblioteca en otro dispositivo o navegador con la misma cuenta y ver los datos | Simulado (los documentos aparecen en el segundo navegador) |
| 9 | Cerrar sesión en Folio | Simulado (revoca y borra el token) |
| 10 | Revocar el acceso de Folio desde la cuenta de Google (myaccount.google.com > Seguridad > Acceso de terceros) y comprobar que Folio pide autorizar de nuevo | Pendiente |
| 11 | Lighthouse en celular: categoría Accesibilidad >= 90 | OK local: 100 en /, /biblioteca, /privacidad y /terminos |
| 12 | Lighthouse en celular: categoría Buenas prácticas >= 90 | OK local: 100 en las mismas páginas |
| 13 | Instalabilidad PWA: DevTools > Application > Manifest sin errores y con opción de instalar. (Las versiones nuevas de Lighthouse ya no tienen categoría PWA; no usar esa categoría como criterio.) | OK local: manifest sin errores y abre sin conexión. Falta instalarla en un celular |
| 14 | Consola del navegador sin errores en inicio, biblioteca, lector y login (los avisos de terceros se anotan aparte) | OK local sin login (GIS y Picker reales cargan sin bloqueos de la CSP). Falta con login real y Picker abierto |
| 15 | Exportar apuntes a Google Docs: se crea el documento con títulos, citas, notas y capturas | Simulado (se crea en la carpeta de Folio, con títulos, citas, notas y capturas en el contenido enviado). Falta ver la conversión real de Google |

## Solo lo puede hacer el dueño

Estos pasos requieren la cuenta del dueño del proyecto de Google Cloud, Search Console, Vercel o el DNS del dominio. Ningún agente ni el líder pueden completarlos:

- Comprar y apuntar el dominio propio (DNS).
- Cargar las variables de entorno en Vercel y redeployar.
- Crear el cliente OAuth y la clave de API en Google Cloud, y restringirlos.
- Verificar el dominio en Search Console con la cuenta dueña del proyecto.
- Completar Branding, Audiencia, Acceso a datos y Clientes en Google Auth Platform.
- Pasar a En producción (se puede hacer sin dominio propio) y enviar a verificación. Responder a Google si pide aclaraciones.
- Agregar las cuentas de prueba mientras la app está en Pruebas.
