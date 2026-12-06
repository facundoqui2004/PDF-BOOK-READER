import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';
import {
  getGoogleClientId,
  settingsRepo,
} from '@/db/repositories/settings.repo';
import type { CloudSyncSettings } from '@/db/types';
import { runGoogleDriveSync, type SyncSummary } from './driveSyncService';
import {
  clearCachedGoogleToken,
  getCachedGoogleToken,
  getCachedGoogleTokenInfo,
  GOOGLE_TOKEN_STORAGE_KEY,
  requestGoogleAccessToken,
  revokeGoogleAccess,
} from './googleAuth';
import { fetchGoogleUserProfile } from './googleDriveApi';

export type SyncStatus = 'idle' | 'syncing' | 'error';

export interface GoogleDriveSyncContextValue {
  isConfigured: boolean;
  isSignedIn: boolean;
  status: SyncStatus;
  progressMessage: string | null;
  lastError: string | null;
  cloudSync: CloudSyncSettings;
  signInWithGoogle: () => Promise<SyncSummary | null>;
  syncNow: (options?: {
    interactive?: boolean;
    silent?: boolean;
  }) => Promise<SyncSummary | null>;
  setAutoSync: (enabled: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  refreshConfig: () => Promise<void>;
}

const GoogleDriveSyncContext =
  createContext<GoogleDriveSyncContextValue | null>(null);

const AUTO_SYNC_DEBOUNCE_MS = 4500;
const PROACTIVE_RENEW_BEFORE_EXPIRY_MS = 4 * 60_000;

export function GoogleDriveSyncProvider({ children }: { children: ReactNode }) {
  const clientId = getGoogleClientId();
  const [cloudSync, setCloudSync] = useState<CloudSyncSettings>({
    folderName: 'Folio PDF Reader',
    autoSync: true,
  });
  const [isSignedIn, setIsSignedIn] = useState(() =>
    Boolean(clientId && getCachedGoogleToken(clientId)),
  );
  const [tokenVersion, setTokenVersion] = useState(0);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [progressMessage, setProgressMessage] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const isSyncingRef = useRef(false);
  const isRenewingRef = useRef(false);
  const autoSyncTimerRef = useRef<number | null>(null);

  const refreshConfig = useCallback(async () => {
    const settings = await settingsRepo.get();
    setCloudSync(settings.cloudSync);
    setIsSignedIn(Boolean(clientId && getCachedGoogleToken(clientId)));
  }, [clientId]);

  useEffect(() => {
    let active = true;
    settingsRepo.get().then((settings) => {
      if (!active) return;
      setCloudSync(settings.cloudSync);
      setIsSignedIn(Boolean(clientId && getCachedGoogleToken(clientId)));
    });
    return () => {
      active = false;
    };
  }, [clientId]);

  const executeSync = useCallback(
    async (options: {
      interactive?: boolean;
      forceConsent?: boolean;
      silent?: boolean;
    }): Promise<SyncSummary | null> => {
      if (isSyncingRef.current) return null;

      if (!navigator.onLine) {
        if (!options.silent) {
          toast.error('Sin conexión a internet para sincronizar con Google.');
        }
        return null;
      }

      if (!clientId) {
        if (!options.silent) {
          toast.error(
            'Falta configurar VITE_GOOGLE_CLIENT_ID en las variables de entorno de Vercel o .env.',
          );
        }
        return null;
      }

      const settings = await settingsRepo.get();

      isSyncingRef.current = true;
      setStatus('syncing');
      setLastError(null);
      setProgressMessage('Iniciando sesión con Google...');

      try {
        const token = await requestGoogleAccessToken(clientId, {
          interactive: options.interactive ?? true,
          forceConsent: options.forceConsent ?? false,
          hint: settings.cloudSync.connectedEmail,
        });
        setIsSignedIn(true);
        setTokenVersion((v) => v + 1);

        if (
          !settings.cloudSync.connectedEmail ||
          !settings.cloudSync.connectedName
        ) {
          const profile = await fetchGoogleUserProfile(token);
          if (profile.email || profile.name || profile.picture) {
            await settingsRepo.update({
              cloudSync: {
                connectedEmail:
                  profile.email ?? settings.cloudSync.connectedEmail,
                connectedName: profile.name ?? settings.cloudSync.connectedName,
                connectedPicture:
                  profile.picture ?? settings.cloudSync.connectedPicture,
              },
            });
          }
        }

        const summary = await runGoogleDriveSync(
          token,
          settings.cloudSync.folderName || 'Folio PDF Reader',
          (msg) => setProgressMessage(msg),
        );

        await refreshConfig();
        setStatus('idle');
        setProgressMessage(null);

        if (!options.silent) {
          const details: string[] = [];
          if (summary.uploadedPdfs > 0) {
            details.push(`${summary.uploadedPdfs} subido(s)`);
          }
          if (summary.downloadedPdfs > 0) {
            details.push(`${summary.downloadedPdfs} descargado(s)`);
          }
          toast.success(
            details.length > 0
              ? `Sincronizado con Google Drive (${details.join(', ')}).`
              : 'Tu biblioteca está sincronizada con Google Drive.',
          );
        }

        return summary;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No se pudo completar la sincronización con Google.';

        if (message.includes('expiró') || message.includes('401')) {
          clearCachedGoogleToken();
          setIsSignedIn(false);
          setTokenVersion((v) => v + 1);
        }

        setStatus('error');
        setLastError(message);
        setProgressMessage(null);

        if (!options.silent) {
          toast.error(message);
        }
        return null;
      } finally {
        isSyncingRef.current = false;
      }
    },
    [clientId, refreshConfig],
  );

  const signInWithGoogle = useCallback(async () => {
    return executeSync({ interactive: true, forceConsent: false, silent: false });
  }, [executeSync]);

  const syncNow = useCallback(
    async (options?: { interactive?: boolean; silent?: boolean }) => {
      return executeSync({
        interactive: options?.interactive ?? true,
        silent: options?.silent ?? false,
      });
    },
    [executeSync],
  );

  const setAutoSync = useCallback(
    async (enabled: boolean) => {
      await settingsRepo.update({ cloudSync: { autoSync: enabled } });
      await refreshConfig();
    },
    [refreshConfig],
  );

  const signOut = useCallback(async () => {
    const token = clientId ? getCachedGoogleToken(clientId) : null;
    await revokeGoogleAccess(token);

    await settingsRepo.update({
      cloudSync: {
        connectedEmail: undefined,
        connectedName: undefined,
        connectedPicture: undefined,
        rootFolderId: undefined,
        lastSyncedAt: undefined,
      },
    });

    setIsSignedIn(false);
    setTokenVersion((v) => v + 1);
    setStatus('idle');
    setLastError(null);
    await refreshConfig();
    toast.success('Sesión de Google cerrada.');
  }, [clientId, refreshConfig]);

  const attemptSilentRenew = useCallback(async () => {
    if (!clientId || !navigator.onLine || isRenewingRef.current) return;
    isRenewingRef.current = true;
    try {
      await requestGoogleAccessToken(clientId, {
        interactive: false,
        forceRefresh: true,
        hint: cloudSync.connectedEmail,
      });
      setIsSignedIn(true);
      setTokenVersion((v) => v + 1);
    } catch {
      // Browser blocked silent renewal or Google session ended; reflect real token state quietly
      setIsSignedIn(Boolean(getCachedGoogleToken(clientId)));
    } finally {
      isRenewingRef.current = false;
    }
  }, [clientId, cloudSync.connectedEmail]);

  // Proactively renew token shortly before expiry while the app stays open
  useEffect(() => {
    if (!clientId || !isSignedIn) return;
    const info = getCachedGoogleTokenInfo(clientId);
    const delayMs = info
      ? Math.max(
          15_000,
          info.expiresAt - Date.now() - PROACTIVE_RENEW_BEFORE_EXPIRY_MS,
        )
      : 0;

    const timer = window.setTimeout(() => {
      if (!info) {
        setIsSignedIn(false);
        return;
      }
      if (document.visibilityState === 'visible') {
        void attemptSilentRenew();
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [clientId, isSignedIn, tokenVersion, attemptSilentRenew]);

  // Keep session state synced across tabs and when returning to the app
  useEffect(() => {
    if (!clientId) return;

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== GOOGLE_TOKEN_STORAGE_KEY && e.key !== null) return;
      const active = Boolean(getCachedGoogleToken(clientId));
      setIsSignedIn(active);
      setTokenVersion((v) => v + 1);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const info = getCachedGoogleTokenInfo(clientId);
      if (!info) {
        setIsSignedIn(false);
        return;
      }
      setIsSignedIn(true);
      if (info.expiresAt - Date.now() <= PROACTIVE_RENEW_BEFORE_EXPIRY_MS) {
        void attemptSilentRenew();
      }
    };

    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clientId, attemptSilentRenew]);

  // Background auto-sync whenever local IndexedDB changes while signed in
  useEffect(() => {
    const scheduleAutoSync = () => {
      if (!cloudSync.autoSync || !isSignedIn || !navigator.onLine) return;

      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
      }

      autoSyncTimerRef.current = window.setTimeout(() => {
        autoSyncTimerRef.current = null;
        void executeSync({ interactive: false, silent: true });
      }, AUTO_SYNC_DEBOUNCE_MS);
    };

    window.addEventListener('folio:local-change', scheduleAutoSync);
    return () => {
      window.removeEventListener('folio:local-change', scheduleAutoSync);
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, [cloudSync.autoSync, isSignedIn, executeSync]);

  return (
    <GoogleDriveSyncContext.Provider
      value={{
        isConfigured: Boolean(clientId),
        isSignedIn,
        status,
        progressMessage,
        lastError,
        cloudSync,
        signInWithGoogle,
        syncNow,
        setAutoSync,
        signOut,
        refreshConfig,
      }}
    >
      {children}
    </GoogleDriveSyncContext.Provider>
  );
}

export function useGoogleDriveSync(): GoogleDriveSyncContextValue {
  const ctx = useContext(GoogleDriveSyncContext);
  if (!ctx) {
    throw new Error(
      'useGoogleDriveSync debe usarse dentro de GoogleDriveSyncProvider',
    );
  }
  return ctx;
}
