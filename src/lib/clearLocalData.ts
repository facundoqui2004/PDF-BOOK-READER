import { db } from '@/db/db';

/**
 * Claves de storage que usa la app. Si agregás una nueva, sumala acá.
 * - folio-theme-cache: ThemeProvider
 * - folio_tts_settings: useSpeechReader
 * - folio_gdrive_token: googleAuth (token de Google)
 */
const APP_STORAGE_KEYS = [
  'folio-theme-cache',
  'folio_tts_settings',
  'folio_gdrive_token',
] as const;

function clearAppKeys(storage: Storage): void {
  for (const key of APP_STORAGE_KEYS) {
    storage.removeItem(key);
  }
}

/**
 * Borra todo lo local de Folio: la base IndexedDB (PDF, subrayados, notas),
 * las claves de la app en localStorage y sessionStorage, y recarga en '/'.
 * No revoca el token de Google: eso lo hace quien llama (ver clearAllData del provider).
 */
export async function clearAllLocalData(): Promise<void> {
  // Si no se puede borrar la base, no recargamos: el usuario vería datos "borrados" que siguen ahí
  await db.delete();

  try {
    clearAppKeys(localStorage);
  } catch {
    // Storage no disponible
  }
  try {
    clearAppKeys(sessionStorage);
  } catch {
    // Storage no disponible
  }

  window.location.replace('/');
}
