# Guía de Deploy en Vercel y Contenedor en Google Drive

Repositorio: `https://github.com/facundoqui2004/PDF-BOOK-READER.git`

Esta aplicación funciona **100% desde el navegador (sin backend)** y sincroniza tus PDFs, miniaturas, progreso de lectura, subrayados y notas directamente con una carpeta dedicada (**contenedor**) en tu propia cuenta de Google Drive.

---

## Estructura del contenedor en Google Drive

Al conectar tu cuenta, Folio crea automáticamente esta carpeta (el nombre es configurable en **Configuración > Google Drive**):

```text
Mi unidad/
└── Folio PDF Reader/
    ├── folio-sync-state.json   # Metadatos, progreso, subrayados, notas y borrados (tombstones)
    ├── pdfs/
    │   └── <documentId>.pdf    # Archivos PDF originales (subida resumible para archivos >2 MB)
    └── covers/
        └── <documentId>.webp   # Miniaturas de portada
```

> **Privacidad:** Folio solicita únicamente el alcance restringido `https://www.googleapis.com/auth/drive.file`, por lo que solo accede a la carpeta y archivos creados por la propia app y nunca al resto de tu Google Drive. Tu API Key de DeepL permanece únicamente en IndexedDB local y no se sube a la nube.

---

## Paso 1: Subir el proyecto a GitHub

Si todavía no inicializaste Git en tu carpeta local:

```bash
git init
git branch -M main
git remote add origin https://github.com/facundoqui2004/PDF-BOOK-READER.git
git add .
git commit -m "Initial commit: Folio PDF Book Reader PWA with Google Drive sync"
git push -u origin main
```

---

## Paso 2: Crear el OAuth 2.0 Client ID en Google Cloud Console

1. Ve a [Google Cloud Console](https://console.cloud.google.com/) y crea un proyecto nuevo (por ejemplo, `pdf-book-reader`).
2. En el menú lateral, ve a **APIs y servicios > Biblioteca**, busca **Google Drive API** y haz clic en **Habilitar**.
3. Ve a **Google Auth Platform** (o **Pantalla de consentimiento de OAuth**):
   - Tipo de usuario: **Externo**.
   - Completa el nombre de la aplicación (`Folio PDF Reader`) y tu correo.
   - En **Público / Usuarios de prueba**, añade **tu cuenta de Gmail** (esto te permite usar la sincronización inmediatamente en modo personal sin necesitar verificación pública de Google).
   - En **Permisos (Scopes)**, agrega `.../auth/drive.file` y `.../auth/userinfo.email`.
4. Ve a **Clientes** (o **Credenciales > Crear credenciales > ID de cliente de OAuth**):
   - Tipo de aplicación: **Aplicación web**.
   - **Orígenes de JavaScript autorizados** (agrega ambos):
     - `http://localhost:5173` *(para desarrollo local)*
     - `https://TU-DOMINIO.vercel.app` *(tu URL final en Vercel)*
   - Copia el **ID de cliente** generado (`xxxxx.apps.googleusercontent.com`).

---

## Paso 3: Desplegar en Vercel

El repositorio ya incluye [vercel.json](./vercel.json) preconfigurado con:
- Rewrites SPA hacia `/index.html`.
- Headers de caché adecuados para la PWA (`sw.js` y `manifest.webmanifest` sin caché; assets en `/assets/` con caché inmutable).
- Header `Cross-Origin-Opener-Policy: same-origin-allow-popups` para el popup de inicio de sesión de Google OAuth.

### Opción A — Dashboard de Vercel (recomendada)
1. Ingresa a [vercel.com/new](https://vercel.com/new) e importa el repositorio `facundoqui2004/PDF-BOOK-READER`.
2. Vercel detectará automáticamente el framework **Vite** (`npm run build` / salida `dist`).
3. En **Environment Variables**, añade:
   - **Name:** `VITE_GOOGLE_CLIENT_ID`
   - **Value:** `tu-client-id.apps.googleusercontent.com`
4. Haz clic en **Deploy**.
5. Copia la URL asignada por Vercel (`https://tu-app.vercel.app`) y asegúrate de tenerla añadida en **Orígenes de JavaScript autorizados** en Google Cloud Console (Paso 2.4).

### Opción B — Vercel CLI
```bash
npx vercel
npx vercel env add VITE_GOOGLE_CLIENT_ID production
npx vercel --prod
```

---

## Paso 4: Conectar y sincronizar desde la app

1. Abre tu app en Vercel (o `npm run dev` en local).
2. Haz clic en **Conectar Drive** en la barra superior o ve a **Configuración > Google Drive**.
   - Si cargaste `VITE_GOOGLE_CLIENT_ID` en Vercel o `.env`, aparecerá detectado automáticamente; también puedes ingresarlo manualmente o cambiar el nombre de la carpeta contenedor desde la misma pestaña.
3. Inicia sesión con tu cuenta de Google y autoriza el acceso limitado a los archivos de Folio.
4. Tus PDFs, progreso de lectura, subrayados y notas quedarán respaldados en tu Google Drive y se sincronizarán automáticamente al abrir la app desde cualquier otro dispositivo.
