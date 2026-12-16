const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

/** Permisos de identidad: siempre se piden al iniciar sesión. */
export const IDENTITY_SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
] as const;

/** Acceso solo a los archivos que Folio abre o crea (Picker y carpeta propia). */
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

const IDENTITY_SCOPE_STRING = IDENTITY_SCOPES.join(' ');
const DRIVE_SCOPE_STRING = [...IDENTITY_SCOPES, DRIVE_FILE_SCOPE].join(' ');

/** 'identity' pide solo login; 'drive' pide login + drive.file. */
export type GoogleAccess = 'identity' | 'drive';

export const GOOGLE_TOKEN_STORAGE_KEY = 'folio_gdrive_token';

const REVOKE_TIMEOUT_MS = 5_000;
const SILENT_TIMEOUT_MS = 12_000;

export type GoogleAuthErrorCode =
  | 'cancelled'
  | 'popup_blocked'
  | 'offline'
  | 'not_configured'
  | 'drive_denied'
  | 'expired'
  | 'unknown';

const GOOGLE_AUTH_MESSAGES: Record<GoogleAuthErrorCode, string> = {
  cancelled:
    'Cancelaste el inicio de sesión con Google. Podés intentarlo de nuevo cuando quieras.',
  popup_blocked:
    'El navegador bloqueó la ventana de Google. Permití las ventanas emergentes para este sitio y probá de nuevo.',
  offline:
    'Sin conexión a internet. Conectate y probá de nuevo.',
  not_configured:
    'El inicio de sesión con Google aún no está configurado en el despliegue (falta VITE_GOOGLE_CLIENT_ID en Vercel/.env).',
  drive_denied:
    'No diste permiso para abrir ni guardar PDF en Drive. Tu cuenta quedó conectada, pero Folio no puede usar Drive hasta que lo autorices.',
  expired:
    'Tu sesión con Google venció. Volvé a iniciar sesión para continuar.',
  unknown:
    'No se pudo completar la autorización con Google. Probá de nuevo en unos minutos.',
};

export class GoogleAuthError extends Error {
  readonly code: GoogleAuthErrorCode;

  constructor(code: GoogleAuthErrorCode, message?: string) {
    super(message ?? GOOGLE_AUTH_MESSAGES[code]);
    this.name = 'GoogleAuthError';
    this.code = code;
  }
}

export function isGoogleAuthError(
  err: unknown,
  code?: GoogleAuthErrorCode,
): err is GoogleAuthError {
  return (
    err instanceof GoogleAuthError && (code === undefined || err.code === code)
  );
}

interface StoredToken {
  accessToken: string;
  expiresAt: number;
  clientId: string;
  /** Scopes concedidos (response.scope). Ausente en versiones anteriores. */
  scope?: string;
}

export interface CachedGoogleTokenInfo {
  accessToken: string;
  expiresAt: number;
  /** true si el token permite Drive. Tokens viejos sin scope cuentan como true. */
  hasDrive: boolean;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: {
    prompt?: string;
    hint?: string;
  }) => void;
}

interface GoogleAccountsNamespace {
  oauth2: {
    initTokenClient: (config: {
      client_id: string;
      scope: string;
      hint?: string;
      callback: (response: GoogleTokenResponse) => void;
      error_callback?: (err: { type?: string; message?: string }) => void;
    }) => GoogleTokenClient;
    revoke: (
      token: string,
      done?: (response?: { successful?: boolean; error?: string }) => void,
    ) => void;
  };
}

declare global {
  interface Window {
    google?: {
      accounts?: GoogleAccountsNamespace;
    };
  }
}

function scopeIncludesDrive(scope: string | undefined): boolean {
  if (scope === undefined) return true;
  return scope.split(/\s+/).includes(DRIVE_FILE_SCOPE);
}

let gisLoadPromise: Promise<void> | null = null;

/**
 * Carga Google Identity Services una sola vez. Si un intento anterior falló,
 * quita el <script> del DOM y permite reintentar (antes quedaba colgado).
 */
export function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    document
      .querySelectorAll<HTMLScriptElement>(`script[src="${GIS_SCRIPT_URL}"]`)
      .forEach((el) => el.remove());

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;

    const fail = () => {
      script.remove();
      gisLoadPromise = null;
      reject(
        new GoogleAuthError(
          'offline',
          'No se pudo cargar Google Identity Services. Verificá tu conexión a internet y probá de nuevo.',
        ),
      );
    };

    script.onload = () => {
      if (window.google?.accounts?.oauth2) {
        resolve();
      } else {
        fail();
      }
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

/** Precarga GIS sin bloquear ni mostrar errores (para que el popup abra dentro del gesto). */
export function preloadGoogleIdentityScript(): void {
  void loadGoogleIdentityScript().catch(() => {
    // Se reintenta cuando el usuario pida iniciar sesión
  });
}

// Copia en memoria por si localStorage falla (modo privado, cuota llena).
let memoryToken: StoredToken | null = null;
let memoryOnly = false;

function writeStoredToken(stored: StoredToken): void {
  memoryToken = stored;
  memoryOnly = false;
  try {
    localStorage.setItem(GOOGLE_TOKEN_STORAGE_KEY, JSON.stringify(stored));
    sessionStorage.removeItem(GOOGLE_TOKEN_STORAGE_KEY);
  } catch {
    memoryOnly = true;
  }
}

function readStoredToken(): StoredToken | null {
  let raw: string | null;
  try {
    raw =
      localStorage.getItem(GOOGLE_TOKEN_STORAGE_KEY) ??
      sessionStorage.getItem(GOOGLE_TOKEN_STORAGE_KEY);
  } catch {
    return memoryToken;
  }

  if (!raw) {
    // Si el token vive solo en memoria (localStorage falló), no lo descartamos.
    if (memoryOnly && memoryToken) return memoryToken;
    memoryToken = null;
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as StoredToken;
    // Migrate legacy sessionStorage token to localStorage once
    try {
      if (!localStorage.getItem(GOOGLE_TOKEN_STORAGE_KEY)) {
        localStorage.setItem(GOOGLE_TOKEN_STORAGE_KEY, raw);
        sessionStorage.removeItem(GOOGLE_TOKEN_STORAGE_KEY);
      }
    } catch {
      // Sin storage, el token queda en memoria
    }
    memoryToken = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function getCachedGoogleTokenInfo(
  clientId: string,
): CachedGoogleTokenInfo | null {
  const parsed = readStoredToken();
  if (!parsed) return null;

  // Require at least 90s remaining before expiry
  if (
    parsed.clientId === clientId &&
    parsed.accessToken &&
    parsed.expiresAt - Date.now() > 90_000
  ) {
    return {
      accessToken: parsed.accessToken,
      expiresAt: parsed.expiresAt,
      hasDrive: scopeIncludesDrive(parsed.scope),
    };
  }

  clearCachedGoogleToken();
  return null;
}

export function getCachedGoogleToken(clientId: string): string | null {
  return getCachedGoogleTokenInfo(clientId)?.accessToken ?? null;
}

/** true si hay un token válido que además permite abrir y guardar en Drive. */
export function cachedTokenHasDrive(clientId: string): boolean {
  return getCachedGoogleTokenInfo(clientId)?.hasDrive ?? false;
}

export function clearCachedGoogleToken(): void {
  memoryToken = null;
  memoryOnly = false;
  try {
    localStorage.removeItem(GOOGLE_TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(GOOGLE_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export interface GoogleTokenRequestOptions {
  /** Por defecto 'identity'. 'drive' pide también drive.file. */
  access?: GoogleAccess;
  interactive?: boolean;
  forceConsent?: boolean;
  forceRefresh?: boolean;
  hint?: string;
}

function mapTokenResponseError(error: string | undefined): GoogleAuthError {
  switch (error) {
    case 'access_denied':
      return new GoogleAuthError('cancelled');
    case 'interaction_required':
    case 'login_required':
    case 'consent_required':
    case 'immediate_failed':
      return new GoogleAuthError('expired');
    default:
      return new GoogleAuthError('unknown');
  }
}

function mapPopupError(type: string | undefined): GoogleAuthError {
  switch (type) {
    case 'popup_failed_to_open':
      return new GoogleAuthError('popup_blocked');
    case 'popup_closed':
      return new GoogleAuthError('cancelled');
    default:
      return new GoogleAuthError('unknown');
  }
}

export async function requestGoogleAccessToken(
  clientId: string,
  options: GoogleTokenRequestOptions = {},
): Promise<string> {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) {
    throw new GoogleAuthError('not_configured');
  }

  const access: GoogleAccess = options.access ?? 'identity';
  const wantsDrive = access === 'drive';

  const cached = getCachedGoogleTokenInfo(trimmedClientId);
  if (
    cached &&
    !options.forceConsent &&
    !options.forceRefresh &&
    (!wantsDrive || cached.hasDrive)
  ) {
    return cached.accessToken;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new GoogleAuthError('offline');
  }

  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new GoogleAuthError('offline');
  }

  const requestedScope = wantsDrive ? DRIVE_SCOPE_STRING : IDENTITY_SCOPE_STRING;
  const trimmedHint = options.hint?.trim() || undefined;
  const interactive = options.interactive !== false;

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let timeoutId: number | null = null;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      fn();
    };

    if (!interactive) {
      timeoutId = window.setTimeout(() => {
        finish(() =>
          reject(
            new GoogleAuthError(
              'expired',
              'La renovación silenciosa de Google tardó demasiado. Volvé a iniciar sesión para continuar.',
            ),
          ),
        );
      }, SILENT_TIMEOUT_MS);
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: trimmedClientId,
      scope: requestedScope,
      hint: trimmedHint,
      callback: (response) => {
        if (response.error || !response.access_token) {
          finish(() => reject(mapTokenResponseError(response.error)));
          return;
        }

        const grantedScope = response.scope ?? requestedScope;
        const expiresInSec = Number(response.expires_in ?? 3600);
        writeStoredToken({
          accessToken: response.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
          clientId: trimmedClientId,
          scope: grantedScope,
        });

        // El token de identidad queda guardado aunque el usuario haya destildado Drive
        if (wantsDrive && !scopeIncludesDrive(grantedScope)) {
          finish(() => reject(new GoogleAuthError('drive_denied')));
          return;
        }

        const accessToken = response.access_token;
        finish(() => resolve(accessToken));
      },
      error_callback: (err) => {
        finish(() => reject(mapPopupError(err.type)));
      },
    });

    // Con prompt '' Google muestra el consentimiento solo si falta algún permiso
    const prompt = options.forceConsent
      ? 'consent select_account'
      : !interactive || trimmedHint
        ? ''
        : 'select_account';

    try {
      tokenClient.requestAccessToken({
        prompt,
        ...(trimmedHint ? { hint: trimmedHint } : {}),
      });
    } catch {
      finish(() => reject(new GoogleAuthError('unknown')));
    }
  });
}

/**
 * Revoca el token en Google y borra siempre el token guardado.
 * Devuelve true solo si Google confirmó la revocación.
 */
export async function revokeGoogleAccess(token: string | null): Promise<boolean> {
  clearCachedGoogleToken();
  if (!token) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

  try {
    await loadGoogleIdentityScript();
  } catch {
    return false;
  }

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) return false;

  return new Promise<boolean>((resolve) => {
    const timeoutId = window.setTimeout(() => resolve(false), REVOKE_TIMEOUT_MS);
    try {
      oauth2.revoke(token, (response) => {
        window.clearTimeout(timeoutId);
        resolve(response?.successful !== false);
      });
    } catch {
      window.clearTimeout(timeoutId);
      resolve(false);
    }
  });
}
