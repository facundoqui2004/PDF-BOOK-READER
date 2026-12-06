const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
].join(' ');

export const GOOGLE_TOKEN_STORAGE_KEY = 'folio_gdrive_token';

interface StoredToken {
  accessToken: string;
  expiresAt: number;
  clientId: string;
}

export interface CachedGoogleTokenInfo {
  accessToken: string;
  expiresAt: number;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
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
    revoke: (token: string, done?: () => void) => void;
  };
}

declare global {
  interface Window {
    google?: {
      accounts?: GoogleAccountsNamespace;
    };
  }
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`,
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('No se pudo cargar Google Identity Services.')),
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(
        new Error(
          'No se pudo cargar el script de Google Identity Services. Verifica tu conexión a internet.',
        ),
      );
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

function readStoredToken(): StoredToken | null {
  try {
    const raw =
      localStorage.getItem(GOOGLE_TOKEN_STORAGE_KEY) ??
      sessionStorage.getItem(GOOGLE_TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    // Migrate legacy sessionStorage token to localStorage once
    if (!localStorage.getItem(GOOGLE_TOKEN_STORAGE_KEY)) {
      localStorage.setItem(GOOGLE_TOKEN_STORAGE_KEY, raw);
      sessionStorage.removeItem(GOOGLE_TOKEN_STORAGE_KEY);
    }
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
    };
  }

  clearCachedGoogleToken();
  return null;
}

export function getCachedGoogleToken(clientId: string): string | null {
  return getCachedGoogleTokenInfo(clientId)?.accessToken ?? null;
}

export function clearCachedGoogleToken(): void {
  try {
    localStorage.removeItem(GOOGLE_TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(GOOGLE_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export async function requestGoogleAccessToken(
  clientId: string,
  options: {
    interactive?: boolean;
    forceConsent?: boolean;
    forceRefresh?: boolean;
    hint?: string;
  } = {},
): Promise<string> {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) {
    throw new Error(
      'El inicio de sesión con Google aún no está configurado en el despliegue (falta VITE_GOOGLE_CLIENT_ID en Vercel/.env).',
    );
  }

  const cached = getCachedGoogleToken(trimmedClientId);
  if (cached && !options.forceConsent && !options.forceRefresh) {
    return cached;
  }

  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services no está disponible.');
  }

  const trimmedHint = options.hint?.trim() || undefined;

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let timeoutId: number | null = null;

    const finishResolve = (token: string) => {
      if (settled) return;
      settled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      resolve(token);
    };

    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      reject(err);
    };

    if (options.interactive === false) {
      timeoutId = window.setTimeout(() => {
        finishReject(
          new Error('La renovación silenciosa de Google excedió el tiempo de espera.'),
        );
      }, 12_000);
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: trimmedClientId,
      scope: DRIVE_SCOPES,
      hint: trimmedHint,
      callback: (response) => {
        if (response.error || !response.access_token) {
          finishReject(
            new Error(
              response.error_description ||
                response.error ||
                'Autorización con Google cancelada o rechazada.',
            ),
          );
          return;
        }

        const expiresInSec = Number(response.expires_in ?? 3600);
        const stored: StoredToken = {
          accessToken: response.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
          clientId: trimmedClientId,
        };
        try {
          localStorage.setItem(GOOGLE_TOKEN_STORAGE_KEY, JSON.stringify(stored));
          sessionStorage.removeItem(GOOGLE_TOKEN_STORAGE_KEY);
        } catch {
          // Ignore quota/private-mode storage failures; token still works in memory
        }
        finishResolve(response.access_token);
      },
      error_callback: (err) => {
        finishReject(
          new Error(
            err.message ||
              (err.type === 'popup_closed'
                ? 'Se cerró la ventana de inicio de sesión de Google.'
                : 'No se pudo abrir la ventana de autorización de Google.'),
          ),
        );
      },
    });

    const prompt = options.forceConsent
      ? 'consent select_account'
      : options.interactive === false || trimmedHint
        ? ''
        : 'select_account';

    tokenClient.requestAccessToken({
      prompt,
      ...(trimmedHint ? { hint: trimmedHint } : {}),
    });
  });
}

export async function revokeGoogleAccess(token: string | null): Promise<void> {
  clearCachedGoogleToken();
  if (!token) return;
  try {
    await loadGoogleIdentityScript();
    window.google?.accounts?.oauth2.revoke(token);
  } catch {
    // Ignore revoke failures when offline
  }
}
