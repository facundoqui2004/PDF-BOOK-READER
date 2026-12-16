import { downloadDriveBlob } from './googleDriveApi';
import { GoogleAuthError } from './googleAuth';

/**
 * Google Picker: deja elegir PDF que ya están en el Drive del usuario.
 * No lista Drive con la API: el Picker es la UI de Google y solo devuelve
 * los archivos que el usuario elige (permiso drive.file).
 * Tipos mínimos propios para no sumar dependencias.
 */

const API_SCRIPT_URL = 'https://apis.google.com/js/api.js';

export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
}

/** Archivo PDF descargado desde Drive, listo para importar a la biblioteca. */
export interface DrivePickedFile {
  file: File;
  driveFileId: string;
}

interface PickerDocument {
  id: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
}

interface PickerCallbackData {
  action: string;
  docs?: PickerDocument[];
}

interface PickerDocsView {
  setMimeTypes: (mimeTypes: string) => PickerDocsView;
  setIncludeFolders: (include: boolean) => PickerDocsView;
  setMode: (mode: string) => PickerDocsView;
}

interface PickerInstance {
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

interface PickerBuilder {
  addView: (view: PickerDocsView) => PickerBuilder;
  enableFeature: (feature: number) => PickerBuilder;
  setOAuthToken: (token: string) => PickerBuilder;
  setDeveloperKey: (key: string) => PickerBuilder;
  setAppId: (appId: string) => PickerBuilder;
  setLocale: (locale: string) => PickerBuilder;
  setOrigin: (origin: string) => PickerBuilder;
  setCallback: (callback: (data: PickerCallbackData) => void) => PickerBuilder;
  build: () => PickerInstance;
}

interface PickerNamespace {
  PickerBuilder: new () => PickerBuilder;
  DocsView: new (viewId: string) => PickerDocsView;
  ViewId: { DOCS: string };
  DocsViewMode: { LIST: string };
  Feature: { MULTISELECT_ENABLED: number };
  Action: { PICKED: string; CANCEL: string; ERROR: string };
}

interface GapiLoadOptions {
  callback: () => void;
  onerror?: () => void;
  ontimeout?: () => void;
  timeout?: number;
}

interface PickerWindow {
  gapi?: { load: (name: string, options: GapiLoadOptions) => void };
  google?: { picker?: PickerNamespace };
}

const pickerWindow = () => window as unknown as PickerWindow;

const PICKER_LOAD_ERROR =
  'No se pudo cargar el selector de Google Drive. Verificá tu conexión y que no lo bloquee un complemento del navegador.';

let apiScriptPromise: Promise<void> | null = null;

function loadApiScript(): Promise<void> {
  if (pickerWindow().gapi) return Promise.resolve();
  if (apiScriptPromise) return apiScriptPromise;

  apiScriptPromise = new Promise<void>((resolve, reject) => {
    document
      .querySelectorAll<HTMLScriptElement>(`script[src="${API_SCRIPT_URL}"]`)
      .forEach((el) => el.remove());

    const script = document.createElement('script');
    script.src = API_SCRIPT_URL;
    script.async = true;

    const fail = () => {
      script.remove();
      apiScriptPromise = null;
      reject(new GoogleAuthError('offline', PICKER_LOAD_ERROR));
    };

    script.onload = () => {
      if (pickerWindow().gapi) resolve();
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return apiScriptPromise;
}

let pickerPromise: Promise<PickerNamespace> | null = null;

function loadPicker(): Promise<PickerNamespace> {
  const loaded = pickerWindow().google?.picker;
  if (loaded) return Promise.resolve(loaded);
  if (pickerPromise) return pickerPromise;

  pickerPromise = loadApiScript()
    .then(
      () =>
        new Promise<PickerNamespace>((resolve, reject) => {
          const gapi = pickerWindow().gapi;
          if (!gapi) {
            reject(new GoogleAuthError('offline', PICKER_LOAD_ERROR));
            return;
          }
          gapi.load('picker', {
            callback: () => {
              const picker = pickerWindow().google?.picker;
              if (picker) resolve(picker);
              else reject(new GoogleAuthError('offline', PICKER_LOAD_ERROR));
            },
            onerror: () =>
              reject(new GoogleAuthError('offline', PICKER_LOAD_ERROR)),
            ontimeout: () =>
              reject(new GoogleAuthError('offline', PICKER_LOAD_ERROR)),
            timeout: 15_000,
          });
        }),
    )
    .catch((err: unknown) => {
      pickerPromise = null;
      throw err;
    });

  return pickerPromise;
}

/** Precarga api.js sin bloquear ni mostrar errores. Llamar solo si hay clientId y API key. */
export function preloadDrivePicker(): void {
  void loadPicker().catch(() => {
    // Se reintenta cuando el usuario abra el selector
  });
}

/**
 * Abre el Google Picker (solo PDF, carpetas navegables, multiselección).
 * Resuelve con los archivos elegidos, [] si el usuario cancela, y rechaza si
 * el Picker reporta error. Siempre libera la instancia.
 */
export async function openDrivePicker(options: {
  accessToken: string;
  apiKey: string;
  appId: string;
}): Promise<PickedDriveFile[]> {
  const picker = await loadPicker();

  return new Promise<PickedDriveFile[]>((resolve, reject) => {
    const view = new picker.DocsView(picker.ViewId.DOCS)
      .setMimeTypes('application/pdf')
      .setIncludeFolders(true)
      .setMode(picker.DocsViewMode.LIST);

    const instance = new picker.PickerBuilder()
      .addView(view)
      .enableFeature(picker.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(options.accessToken)
      .setDeveloperKey(options.apiKey)
      .setAppId(options.appId)
      .setLocale('es')
      .setOrigin(window.location.origin)
      .setCallback((data) => {
        if (data.action === picker.Action.PICKED) {
          resolve(
            (data.docs ?? []).map((doc) => ({
              id: doc.id,
              name: doc.name,
              mimeType: doc.mimeType,
              sizeBytes: doc.sizeBytes,
            })),
          );
        } else if (data.action === picker.Action.CANCEL) {
          resolve([]);
        } else if (data.action === picker.Action.ERROR) {
          reject(
            new Error(
              'Google Drive no pudo mostrar tus archivos. Probá de nuevo en unos minutos.',
            ),
          );
        } else {
          return;
        }
        instance.dispose();
      })
      .build();

    instance.setVisible(true);
  });
}

/** Descarga un archivo de Drive (files/{id}?alt=media) como File PDF. */
export async function downloadDrivePdf(
  accessToken: string,
  driveFileId: string,
  fileName: string,
): Promise<File> {
  const blob = await downloadDriveBlob(accessToken, driveFileId);
  return new File([blob], fileName, { type: 'application/pdf' });
}
