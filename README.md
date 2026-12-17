# Folio

**Leé, subrayá y estudiá tus PDF desde tu Google Drive**

- Leé PDF largos sin demoras, con vista continua, guía línea por línea y lectura en voz alta.
- Subrayá con etiquetas por color, agregá notas, traducí y exportá tus apuntes a Markdown o a Google Docs.
- Todo queda en tu navegador (PWA sin backend, funciona offline) y, si querés, se sincroniza con tu Google Drive.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffacundoqui2004%2FPDF-BOOK-READER&env=VITE_GOOGLE_CLIENT_ID,VITE_GOOGLE_API_KEY,VITE_GOOGLE_APP_ID&envDescription=Variables%20opcionales%20para%20sincronizar%20con%20Google%20Drive%3A%20Client%20ID%2C%20API%20key%20de%20Picker%20y%20n%C3%BAmero%20de%20proyecto.%20Sin%20ellas%20Folio%20funciona%20100%25%20local)

---

## Demo de funcionalidades

> Recorrido por **carpetas opcionales**, **vista de una página**, **guía visual línea por línea** y **dictado de voz sincronizado** con selector inteligente de voces (ES / EN).

![Demo de Folio](./docs/demo.gif)

🎬 *También disponible en video HD (1280×760): [`docs/demo.webm`](./docs/demo.webm)*

---

## Características principales

### 1. Biblioteca local, carpetas y gestión de PDFs
- Importación mediante **drag & drop** en cualquier parte de la biblioteca o selector múltiple de archivos.
- **Carpetas opcionales** para agrupar tus PDFs por materia, tema o proyecto: creá, renombrá o eliminá carpetas (sin borrar los PDFs), mové documentos desde el menú `⋮` o **arrastrando tarjetas sobre una carpeta**, y filtrá por *Todos*, *Sin carpeta* o cualquier carpeta.
- Grilla responsiva con miniatura automática de la primera página (WebP), título, carpeta, barra y porcentaje de progreso, páginas, tamaño y fecha de última apertura.
- Búsqueda por título/archivo, ordenamiento (recientes, A–Z, progreso), renombrado e indicador de almacenamiento local ocupado.
- Eliminación atómica que libera tanto el binario del PDF como sus anotaciones en IndexedDB.

### 2. Visor continuo, una página, línea por línea y dictado de voz
- **Dos modos de lectura**: vista **Continua** virtualizada con `@tanstack/react-virtual` (`overscan: 2`) para PDFs de **+500 páginas** sin lag, y vista de **Una página** centrada con flechas laterales (`←` / `→`).
- **Guía de lectura línea por línea**: resalta el renglón activo atenuando el resto de la página para mantener el foco (`↑` / `↓`, clic directo en cualquier línea o paso automático de página).
- **Dictado de voz gratuito (Web Speech API)** sincronizado con la guía línea por línea: lee cada renglón en voz alta avanzando automáticamente, con **detección automática de idioma (ES / EN)**, selector de voces (priorizando voces *Natural / Neural / Google*) y control de velocidad (`0.75x` a `2x`).
- Canvas HiDPI (`devicePixelRatio`) + capa de texto seleccionable nativa de **PDF.js v6**.
- Guardado automático de **última página**, **posición exacta del scroll**, **modo de vista** y **nivel de zoom / modo de ajuste** (`Ajustar al ancho`, `Página completa` o zoom personalizado).
- Búsqueda de texto en todo el documento con **`Ctrl + F`** (progresiva y no bloqueante) con resaltado de coincidencias.

### 3. Subrayado y anotaciones (estilo Adobe Acrobat)
- Menú flotante contextual al seleccionar texto con **6 etiquetas por color**: Encabezado 1 (rojo), Encabezado 2 (naranja), Texto (verde), Ejemplo (amarillo), Definición (celeste) e Importante (violeta). Se pueden renombrar y cambiar de función desde el panel lateral.
- **Exportación a Markdown (`.md`)**: cada etiqueta se convierte según su función (`#`, `##`, texto, cita o dato clave), con página y notas, en orden de lectura.
- **Vista previa con formato**, **copiar con formato** y **exportar a Google Docs**: el documento de Docs se crea en tu Drive con títulos, citas, notas y capturas, usando el permiso `drive.file`.
- **Captura de imágenes**: con el botón de recorte (o la tecla `C`) arrastrás un recuadro sobre una figura, tabla o fórmula y queda incrustada en el `.md`, en su lugar del orden de lectura y con nota opcional. El archivo no necesita adjuntos.
- **Resumen con Claude**: *Copiar para Claude* prepara los subrayados etiquetados para pegarlos en tu chat; la respuesta se guarda junto al PDF y se descarga en `.md`.
- Notas y comentarios vinculados a cualquier fragmento subrayado (con atajo `Ctrl + Enter` para guardar).
- Coordenadas guardadas en formato **normalizado `[0..1]`** respecto al tamaño de página para mantenerse alineadas a cualquier nivel de zoom.
- Clic directo sobre cualquier subrayado existente para cambiar color, editar su nota, traducirlo o eliminarlo.
- Panel lateral desplegable con búsqueda, filtro por color o solo notas, edición inline y salto directo a la página y posición exacta del fragmento.

### 4. Traducción contextual integrada
- Botón **"Traducir"** en el menú de selección y sobre subrayados existentes (inglés → español por defecto, con selector rápido e intercambio de idiomas).
- Servicio modular desacoplado con caché en memoria:
  - **MyMemory** por defecto (gratuita, sin registro y con fragmentación automática para párrafos largos).
  - **LibreTranslate** (URL de instancia configurable).
  - **DeepL API** (soporte para API Key Free/Pro y proxy CORS opcional en Configuración).
- Opción **"Guardar nota"** para adjuntar la traducción directamente como comentario del fragmento.

### 5. Sincronización con Google Drive (opcional)
- Autenticación 100% en navegador mediante **Google Identity Services (OAuth 2.0)**. Al iniciar sesión se piden solo `openid`, `userinfo.email` y `userinfo.profile`. El permiso `drive.file` se pide recién cuando usás Drive. Son los únicos permisos que usa Folio.
- Para abrir PDF que ya están en tu Drive se usa **Google Picker**: vos elegís los archivos y Folio solo accede a esos (no lista tu Drive con la API). Al sincronizar, Folio guarda una copia en su propia carpeta y no modifica el original.
- Respaldo y sincronización bidireccional multidispositivo en `Mi unidad / Folio PDF Reader/`:
  - `folio-sync-state.json` (metadatos, progreso, subrayados, notas y borrados).
  - `pdfs/` (subida resumible para archivos >2 MB, sin re-subir PDFs existentes).
  - `covers/` (miniaturas WebP).
- Auto-sincronización en segundo plano cuando hay sesión activa.

### 6. Interfaz y experiencia de lectura
- Soporte completo para **Modo Claro**, **Modo Sepia (Lectura)** y **Modo Oscuro**.
- Instalable como **PWA** con Service Worker y worker local de PDF.js precacheado para funcionar 100% offline.

---

## Atajos de teclado

| Atajo | Acción |
| --- | --- |
| `→` / `PageDown` | Página siguiente |
| `←` / `PageUp` | Página anterior |
| `↑` / `↓` | Desplazamiento vertical suave (o línea anterior / siguiente en modo *Línea a línea*) |
| `L` | Activar / desactivar la guía visual *Línea a línea* (en modo *Una página*) |
| `V` | Iniciar / pausar el dictado de voz sincronizado línea por línea |
| `C` | Capturar una zona de la página como imagen para el Markdown (`Esc` cancela) |
| `Home` / `End` | Ir a la primera / última línea de la página (en modo *Línea a línea*) |
| `Ctrl + rueda` | Zoom in / Zoom out manteniendo la línea actual |
| `Ctrl + +` / `Ctrl + -` | Acercar / Alejar |
| `Ctrl + 0` | Restablecer a ajustar al ancho |
| `Ctrl + F` | Abrir buscador de texto dentro del PDF |
| `Enter` / `Shift + Enter` | Siguiente / Anterior coincidencia en búsqueda |
| `1` a `6` | Subrayar con esa etiqueta el texto seleccionado o la línea activa (en modo *Línea a línea*) |
| `Ctrl + Enter` | Guardar nota rápidamente en el editor flotante o lateral |
| `Esc` | Cerrar búsqueda o popovers flotantes |

---

## Stack tecnológico

| Capa | Tecnología |
| --- | --- |
| Framework | React 19, TypeScript, Vite |
| Estilos y UI | Tailwind CSS v4, shadcn/ui, Lucide Icons, Sonner |
| Motor PDF | `pdfjs-dist` (worker local offline) |
| Virtualización | `@tanstack/react-virtual` |
| Persistencia Local | IndexedDB mediante **Dexie.js** y `dexie-react-hooks` |
| PWA | `vite-plugin-pwa` (Workbox) |
| Sincronización Cloud | Google Identity Services (OAuth 2.0) + Google Drive API v3 + Google Picker |

---

## Arquitectura del proyecto

```text
src/
├── app/
│   └── ThemeProvider.tsx              # Gestión de temas Claro, Sepia y Oscuro
├── components/ui/                     # Componentes base de shadcn/ui
├── db/
│   ├── db.ts                          # Esquema Dexie.js con migraciones e índices
│   ├── types.ts                       # Tipos de dominio
│   └── repositories/                  # documents.repo, folders.repo, highlights.repo, settings.repo
├── features/
│   ├── library/                       # Grilla de libros, carpetas, drag & drop, almacenamiento
│   ├── reader/
│   │   ├── engine/                    # Worker PDF.js y generador de miniaturas
│   │   ├── components/                # VirtualizedPdfViewer, SinglePagePdfViewer, LineFocusOverlay, PdfPage, ReaderToolbar, SearchBar
│   │   ├── hooks/                     # usePdfDocument, usePdfSearch, useLineByLineReader, useSpeechReader, useReaderShortcuts
│   │   ├── utils/                     # pageLines (detección de líneas y reconstrucción de texto)
│   │   └── ReaderView.tsx
│   ├── annotations/                   # Geometría normalizada, HighlightOverlay, popovers y sidebar
│   ├── translation/                   # Servicio modular + proveedores (MyMemory, LibreTranslate, DeepL)
│   ├── sync/                          # OAuth GIS, cliente Drive API v3, Google Picker (drivePicker.ts) y motor de sync bidireccional
│   └── settings/                      # SettingsDialog (Lectura, Traducción y Google Drive)
├── lib/                               # Marca (brand.ts), utilidades (cn, formateadores), borrado de datos locales
└── styles/globals.css                 # Tailwind v4, tokens de temas y capa .textLayer
scripts/                               # generate-icons.mjs (npm run icons)
docs/                                  # DEPLOY, VERIFICACION_GOOGLE, VALIDACION_FINAL y demo
```

### Tablas de IndexedDB (Dexie.js)

| Tabla | Propósito |
| --- | --- |
| `documents` | Metadatos ligeros, `folderId` opcional, miniatura de portada y progreso de lectura (`currentPage`, `scrollOffsetRatio`, `zoom`, `fitMode`, `viewMode`, `percentage`) |
| `documentFiles` | Blobs binarios de los PDFs (separados 1:1 para mantener rápida la vista de biblioteca) |
| `folders` | Carpetas opcionales de usuario (`id`, `name`, `createdAt`, `updatedAt`) sincronizadas con Google Drive |
| `highlights` | Subrayados con índice compuesto `[documentId+pageNumber]`, color, texto, nota y rectángulos normalizados `[0..1]` |
| `settings` | Preferencias globales de tema, lectura, traducción y configuración del contenedor de Google Drive |
| `syncTombstones` | Registro de eliminaciones locales para propagar borrados entre dispositivos al sincronizar con Google Drive |

---

## Instalación y desarrollo local

### Requisitos
- Node.js `>= 22.13`
- npm

### Pasos

```bash
# 1. Clonar el repositorio
git clone https://github.com/facundoqui2004/PDF-BOOK-READER.git
cd PDF-BOOK-READER

# 2. Instalar dependencias
npm install

# 3. (Opcional) Configurar variables de entorno para Google Drive
cp .env.example .env
# Editá .env: VITE_GOOGLE_CLIENT_ID, VITE_GOOGLE_API_KEY y VITE_GOOGLE_APP_ID.
# Sin ellas la app funciona 100% local (sin sincronización).

# 4. Iniciar servidor de desarrollo
npm run dev
```

### Scripts disponibles

```bash
npm run dev       # Servidor de desarrollo con HMR
npm run build     # Verificación de tipos (tsc -b) + build de producción + PWA
npm run preview   # Vista previa local del build de producción
npm run lint      # Análisis estático con oxlint
```

---

## Deploy en Vercel y configuración de Google Drive

Variables de entorno (todas opcionales; sin ellas Folio funciona local):

| Variable | Uso |
| --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | ID de cliente OAuth 2.0 (aplicación web) para iniciar sesión |
| `VITE_GOOGLE_API_KEY` | Clave de API para Google Picker |
| `VITE_GOOGLE_APP_ID` | Número de proyecto de Google Cloud |

Rutas de la app: `/` (inicio público), `/biblioteca`, `/privacidad` (alias `/privacy`) y `/terminos` (alias `/terms`).

Guías:
- **[docs/DEPLOY.md](./docs/DEPLOY.md)**: importar en Vercel, variables, Google Cloud, dominio propio, CSP y problemas frecuentes.
- **[docs/VERIFICACION_GOOGLE.md](./docs/VERIFICACION_GOOGLE.md)**: checklist para la verificación de marca de Google (requiere dominio propio).
- **[docs/VALIDACION_FINAL.md](./docs/VALIDACION_FINAL.md)**: chequeos antes de publicar.

Para un deploy en Vercel: importá el repo, cargá las tres variables en Production y Preview, y redeployá si las cambiás después.

---

## Licencia

Distribuido bajo licencia **MIT**.
