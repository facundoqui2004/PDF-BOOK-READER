const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
].join(' ');

const SESSION_TOKEN_KEY = 'folio_gdrive_token';

interface StoredToken {
  accessToken: string;
  expiresAt: number;
  clientId: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsNamespace {
  oauth2: {
    initTokenClient: (config: {
      client_id: string;
      scope: string;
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

export function getCachedGoogleToken(clientId: string): string | null {
  try {
    const raw = sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    // Require at least 90s remaining before expiry
    if (
      parsed.clientId === clientId &&
      parsed.accessToken &&
      parsed.expiresAt - Date.now() > 90_000
    ) {
      return parsed.accessToken;
    }
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    return null;
  } catch {
    return null;
  }
}

export function clearCachedGoogleToken(): void {
  sessionStorage.removeItem(SESSION_TOKEN_KEY);
}

export async function requestGoogleAccessToken(
  clientId: string,
  options: { interactive?: boolean; forceConsent?: boolean } = {},
): Promise<string> {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) {
    throw new Error(
      'El inicio de sesión con Google aún no está configurado en el despliegue (falta VITE_GOOGLE_CLIENT_ID en Vercel/.env).',
    );
  }

  const cached = getCachedGoogleToken(trimmedClientId);
  if (cached && !options.forceConsent) {
    return cached;
  }

  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services no está disponible.');
  }

  return new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: trimmedClientId,
      scope: DRIVE_SCOPES,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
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
        sessionStorage.setItem(SESSION_TOKEN_KEY, JSON.stringify(stored));
        resolve(response.access_token);
      },
      error_callback: (err) => {
        reject(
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
      : options.interactive === false
        ? ''
        : 'select_account';

    tokenClient.requestAccessToken({ prompt });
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
