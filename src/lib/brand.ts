/**
 * Identidad de la app. Es la única fuente del nombre y los textos de marca:
 * la usan la UI, index.html, el manifest y las páginas generadas (vite.config.ts).
 * No debe depender de APIs del navegador ni de import.meta.env.
 */
export const BRAND = {
  name: 'Folio',
  shortName: 'Folio',
  tagline: 'Leé, subrayá y estudiá tus PDF desde tu Google Drive',
  description:
    'Lector de PDF para estudiar: subrayados por color, notas, traducción y lectura en voz alta. Funciona sin conexión y se sincroniza con tu Google Drive si querés.',
  /** Correo público de soporte (se muestra en la app, Privacidad y Términos). */
  supportEmail: 'facundoq654@gmail.com',
  /** Responsable de la app (Privacidad y Términos). */
  owner: 'Facundo Quiñonez',
  /** País del responsable. */
  country: 'Argentina',
  /**
   * Dominio propio, sin barra final (https://...). Vacío: el build usa la URL
   * de producción de Vercel.
   */
  siteUrl: '',
  /**
   * Nombre real de la carpeta en el Drive de los usuarios. La sincronización la
   * busca por este nombre: cambiarlo sin renombrar antes la carpeta existente
   * crearía una vacía y dejaría huérfana la biblioteca ya sincronizada.
   */
  driveFolderName: 'Folio PDF Reader',
} as const;
