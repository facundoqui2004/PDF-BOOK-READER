# Folio — PDF Book Reader

Aplicación Web Progresiva (**PWA**) para lectura, gestión y estudio de libros y documentos PDF **100% desde el navegador (sin backend)**, con almacenamiento local en IndexedDB, renderizado virtualizado para libros extensos (+500 páginas), subrayado y notas estilo Adobe Acrobat, traducción contextual y sincronización opcional con un contenedor dedicado en tu cuenta de Google Drive.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffacundoqui2004%2FPDF-BOOK-READER&env=VITE_GOOGLE_CLIENT_ID&envDescription=Google%20OAuth%202.0%20Web%20Client%20ID%20(opcional%20para%20sincronizar%20con%20Google%20Drive))

---

## Características principales

### 1. Biblioteca local y gestión de PDFs
- Importación mediante **drag & drop** en cualquier parte de la biblioteca o selector múltiple de archivos.
- Grilla responsiva con miniatura automática de la primera página (WebP), título, barra y porcentaje de progreso, páginas, tamaño y fecha de última apertura.
- Búsqueda por título/archivo, ordenamiento (recientes, A–Z, progreso), renombrado e indicador de almacenamiento local ocupado.
- Eliminación atómica que libera tanto el binario del PDF como sus anotaciones en IndexedDB.

### 2. Visor virtualizado y persistencia exacta de progreso
- Renderizado virtualizado con `@tanstack/react-virtual` (`overscan: 2`): solo mantiene montadas las páginas visibles y adyacentes, permitiendo abrir PDFs de **+500 páginas** sin lag ni alto consumo de RAM.
- Canvas HiDPI (`devicePixelRatio`) + capa de texto seleccionable nativa de **PDF.js v6**.
- Guardado automático de **última página**, **posición exacta del scroll** y **nivel de zoom / modo de ajuste** (`Ajustar al ancho`, `Página completa` o zoom personalizado), restaurando el punto exacto al reabrir el documento.
- Búsqueda de texto en todo el documento con **`Ctrl + F`** (progresiva y no bloqueante) con resaltado de coincidencias.

### 3. Subrayado y anotaciones (estilo Adobe Acrobat)
- Menú flotante contextual al seleccionar texto con **4 colores** de subrayado (**Amarillo, Verde, Celeste y Rojo**).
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

### 5. Sincronización con contenedor en Google Drive (opcional)
- Autenticación 100% en navegador mediante **Google Identity Services (OAuth 2.0)** con el permiso restringido `drive.file` (Folio solo accede a su propia carpeta contenedor).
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
| `↑` / `↓` | Desplazamiento vertical suave |
| `Ctrl + rueda` | Zoom in / Zoom out manteniendo la línea actual |
| `Ctrl + +` / `Ctrl + -` | Acercar / Alejar |
| `Ctrl + 0` | Restablecer a ajustar al ancho |
| `Ctrl + F` | Abrir buscador de texto dentro del PDF |
| `Enter` / `Shift + Enter` | Siguiente / Anterior coincidencia en búsqueda |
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
| Sincronización Cloud | Google Identity Services (OAuth 2.0) + Google Drive API v3 |

---

## Arquitectura del proyecto

```text
src/
├── app/
│   └── ThemeProvider.tsx              # Gestión de temas Claro, Sepia y Oscuro
├── components/ui/                     # Componentes base de shadcn/ui
├── db/
│   ├── db.ts                          # Esquema Dexie.js (v2) e índices
│   ├── types.ts                       # Tipos de dominio
│   └── repositories/                  # documents.repo, highlights.repo, settings.repo
├── features/
│   ├── library/                       # Grilla de libros, drag & drop, almacenamiento
│   ├── reader/
│   │   ├── engine/                    # Worker PDF.js y generador de miniaturas
│   │   ├── components/                # VirtualizedPdfViewer, PdfPage, ReaderToolbar, SearchBar
│   │   ├── hooks/                     # usePdfDocument, usePdfSearch, useReaderShortcuts
│   │   └── ReaderView.tsx
│   ├── annotations/                   # Geometría normalizada, HighlightOverlay, popovers y sidebar
│   ├── translation/                   # Servicio modular + proveedores (MyMemory, LibreTranslate, DeepL)
│   ├── sync/                          # OAuth GIS, cliente Drive API v3 y motor de sync bidireccional
│   └── settings/                      # SettingsDialog (Lectura, Traducción y Google Drive)
├── lib/                               # Utilidades (cn, formateadores)
└── styles/globals.css                 # Tailwind v4, tokens de temas y capa .textLayer
```

### Tablas de IndexedDB (Dexie.js)

| Tabla | Propósito |
| --- | --- |
| `documents` | Metadatos ligeros, miniatura de portada y progreso de lectura (`currentPage`, `scrollOffsetRatio`, `zoom`, `fitMode`, `percentage`) |
| `documentFiles` | Blobs binarios de los PDFs (separados 1:1 para mantener rápida la vista de biblioteca) |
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
# Edita .env y coloca tu VITE_GOOGLE_CLIENT_ID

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

Consulta la guía completa paso a paso en **[DEPLOY_VERCEL_DRIVE.md](./DEPLOY_VERCEL_DRIVE.md)** para:
1. Habilitar **Google Drive API** y crear tu **OAuth 2.0 Client ID** en Google Cloud Console.
2. Desplegar en **Vercel** con `vercel.json` y configurar `VITE_GOOGLE_CLIENT_ID`.
3. Conectar tu cuenta y sincronizar tu biblioteca entre dispositivos.

---

## Licencia

Distribuido bajo licencia **MIT**.
