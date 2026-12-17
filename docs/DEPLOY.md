# Deploy de Folio en Vercel

Folio es una PWA estática (Vite + React). No tiene servidor: Vercel solo sirve el build de `dist/`. La sincronización con Google Drive es opcional; sin Client ID la app funciona 100% local.

## 1. Importar el repo en Vercel

1. En Vercel: **Add New > Project** y elegí el repositorio.
2. Framework: **Vite** (ya viene en `vercel.json`). Build: `npm run build`. Output: `dist`.
3. Antes de desplegar, cargá las variables del paso 2 (o después, y redeployá).

## 2. Variables de entorno

Configurar en **Project Settings > Environment Variables**, en **Production** y en **Preview**:

| Variable | Qué es |
| --- | --- |
| `VGOOGLE_CLIENT_ID` | ID de cliente OAuth 2.0 (tipo "Aplicación web") |
| `VGOOGLE_API_KEY` | Clave de API para Google Picker |
| `VGOOGLE_APP_ID` | Opcional. Número de proyecto de Google Cloud (no el ID del proyecto). Si falta, se toma del comienzo del Client ID |

Importante:
- Las variables que empiezan con `VGOOGLE_` se **incrustan en el build**. Si las cambiás o las agregás, hay que **redeployar** (Deployments > ⋮ > Redeploy). Sin redeploy no hacen efecto.
- No pongas valores reales en el repo. `.env.example` solo tiene nombres vacíos.
- Si falta alguna, la app sigue funcionando sin Drive.

## 3. Google Cloud: proyecto, APIs y credenciales

1. En [Google Cloud Console](https://console.cloud.google.com/) creá un proyecto (o usá uno existente).
2. **APIs y servicios > Biblioteca**: habilitá **Google Drive API** y **Google Picker API**.
3. **Google Auth Platform** (antes "Pantalla de consentimiento de OAuth"): completá Branding, Audiencia y Acceso a datos. El detalle está en [VERIFICACION_GOOGLE.md](./VERIFICACION_GOOGLE.md).
4. **Credenciales > Crear credenciales > ID de cliente de OAuth**, tipo **Aplicación web**.
   - **Orígenes de JavaScript autorizados**: `https://TU-DOMINIO` y `http://localhost:5173` (para desarrollo).
   - Copiá el Client ID en `VGOOGLE_CLIENT_ID`.
5. **Credenciales > Crear credenciales > Clave de API**:
   - Restricción de aplicación: **Referrers HTTP** con `https://TU-DOMINIO/*` (y `http://localhost:5173/*` si desarrollás).
   - Restricción de API: **solo "Google Picker API"**.
   - Copiala en `VGOOGLE_API_KEY`.
6. Opcional: **Panel (Dashboard) > Información del proyecto > Número de proyecto**: copiá el número en `VGOOGLE_APP_ID`.

### Previews de Vercel

Cada preview tiene una URL distinta (`...-git-rama-...vercel.app`). El login con Google **no funciona** en esa URL salvo que la agregues como origen autorizado en el cliente OAuth y como referrer en la clave de API. Para pruebas, usá el dominio de producción o `localhost`.

## 4. Dominio propio

Hoy el proyecto se publica en `*.vercel.app`. Para la verificación de marca de Google hace falta un **dominio propio verificado en Search Console**; un `*.vercel.app` no alcanza.

1. Vercel: **Project > Settings > Domains > Add**, y poné tu dominio (por ejemplo `TU-DOMINIO`).
2. En el proveedor de DNS, cargá los registros que indica Vercel. Normalmente:
   - Dominio raíz: registro `A` a `76.76.21.21`.
   - `www`: registro `CNAME` a `cname.vercel-dns.com`.
   - Verificá siempre los valores que muestre tu panel de Vercel, que son los que mandan.
3. HTTPS: Vercel emite el certificado automáticamente (Let's Encrypt) una vez que el DNS apunta.
4. Redirigí `www` al dominio principal desde Vercel (Domains > dominio `www` > Redirect to `TU-DOMINIO`).
5. Completá `siteUrl` en `src/lib/brand.ts` con `https://TU-DOMINIO` (sin barra final). Con eso el build genera `og:url`, `sitemap.xml` con URL absoluta y las URLs de imagen social correctas. Si queda vacío, el build usa la URL de producción de Vercel.
6. Agregá el dominio nuevo a los orígenes autorizados del Client ID y a los referrers de la clave de API, y quitá lo que ya no uses.

## 5. Cabeceras y CSP (`vercel.json`)

- **Content-Security-Policy**: limita de dónde se cargan scripts, estilos, imágenes y conexiones. Permite Google Identity (`accounts.google.com`), `apis.google.com` (Picker), Drive y Docs en iframes.
- **`connect-src ... https:`** es intencional: el usuario puede configurar su propio servidor de LibreTranslate o un proxy CORS para DeepL, y esas URLs no se conocen de antemano. Por eso no es una lista cerrada de dominios.
- **Strict-Transport-Security**: fuerza HTTPS por dos años (sin `preload`).
- **Permissions-Policy**: desactiva cámara, micrófono y geolocalización.
- **Cross-Origin-Opener-Policy: same-origin-allow-popups**: necesario para que el popup de Google pueda devolver el token.
- **Cache**: `index.html`, `sw.js` y las páginas de ruta (`/`, `/biblioteca`, `/privacidad`, `/terminos`) se sirven sin caché para que las actualizaciones lleguen. Los archivos de `/assets/` tienen caché larga porque su nombre cambia con cada build.

Si agregás un recurso externo nuevo (una fuente, un CDN), la CSP lo bloquea hasta que lo sumes en `vercel.json`. La consola del navegador muestra el error `Refused to ...`.

## 6. Problemas frecuentes

| Mensaje o síntoma | Causa y solución |
| --- | --- |
| "El navegador bloqueó la ventana de Google" (popup bloqueado) | Permití las ventanas emergentes para el sitio y volvé a intentar. |
| "Cancelaste el inicio de sesión" | No es un fallo: podés reintentar cuando quieras. |
| `Error 400: origin_mismatch` (en la ventana de Google) | El origen desde el que abrís Folio no está en "Orígenes de JavaScript autorizados" del Client ID. Agregalo (con `https://`, sin barra final), guardá y esperá unos minutos. |
| "No diste permiso para abrir ni guardar PDF en Drive" | La cuenta quedó conectada, pero no autorizaste `drive.file`. Volvé a conectar y aceptá el permiso. |
| Error del Picker por la API key (`Error 400` o `API key not valid`) | La clave está mal copiada, no existe, o su restricción de referrer no incluye el dominio actual. Revisá `VGOOGLE_API_KEY` y redeployá. |
| `403 access_not_configured` o "API has not been used in project" | La API no está habilitada en ese proyecto. Habilitá **Google Drive API** y **Google Picker API** y reintentá. |
| "Tu sesión con Google venció" | Volvé a iniciar sesión. Es normal tras un tiempo sin uso. |
| "Sin conexión a internet" | Folio sigue funcionando local. Reintentá al volver la conexión. |
| "El inicio de sesión con Google aún no está configurado" | Falta `VGOOGLE_CLIENT_ID` en Vercel. Cargala en Production y Preview y redeployá. |
| El login funciona en producción pero no en un preview | Ver "Previews de Vercel" arriba. |
| Cambié una variable y no pasa nada | Las variables `VGOOGLE_` se incrustan en el build: redeployá. |
| Errores `Refused to ...` en la consola | La CSP bloquea un recurso externo nuevo. Sumalo en `vercel.json` (ver sección 5). |
