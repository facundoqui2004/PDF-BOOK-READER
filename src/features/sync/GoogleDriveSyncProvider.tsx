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
  getEffectiveGoogleClientId,
  settingsRepo,
} from '@/db/repositories/settings.repo';
import type { CloudSyncSettings } from '@/db/types';
import { runGoogleDriveSync, type SyncSummary } from './driveSyncService';
import {
  clearCachedGoogleToken,
  getCachedGoogleToken,
  requestGoogleAccessToken,
  revokeGoogleAccess,
} from './googleAuth';
import { fetchGoogleUserEmail } from './googleDriveApi';

export type SyncStatus = 'idle' | 'syncing' | 'error';

export interface GoogleDriveSyncContextValue {
  isConfigured: boolean;
  hasActiveToken: boolean;
  status: SyncStatus;
  progressMessage: string | null;
  lastError: string | null;
  cloudSync: CloudSyncSettings;
  connectAndSync: () => Promise<SyncSummary | null>;
  syncNow: (options?: {
    interactive?: boolean;
    silent?: boolean;
  }) => Promise<SyncSummary | null>;
  disconnect: () => Promise<void>;
  refreshConfig: () => Promise<void>;
}

const GoogleDriveSyncContext =
  createContext<GoogleDriveSyncContextValue | null>(null);

const AUTO_SYNC_DEBOUNCE_MS = 4500;

export function GoogleDriveSyncProvider({ children }: { children: ReactNode }) {
  const [cloudSync, setCloudSync] = useState<CloudSyncSettings>({
    googleClientId: '',
    folderName: 'Folio PDF Reader',
    autoSync: true,
  });
  const [hasActiveToken, setHasActiveToken] = useState(false);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [progressMessage, setProgressMessage] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const isSyncingRef = useRef(false);
  const autoSyncTimerRef = useRef<number | null>(null);

  const refreshConfig = useCallback(async () => {
    const settings = await settingsRepo.get();
    setCloudSync(settings.cloudSync);
    const clientId = getEffectiveGoogleClientId(settings.cloudSync);
    setHasActiveToken(Boolean(clientId && getCachedGoogleToken(clientId)));
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  const executeSync = useCallback(
    async (options: {
      interactive?: boolean;
      forceConsent?: boolean;
      silent?: boolean;
    }): Promise<SyncSummary | null> => {
      if (isSyncingRef.current) return null;

      if (!navigator.onLine) {
        if (!options.silent) {
          toast.error('Sin conexión a internet para sincronizar con Google Drive.');
        }
        return null;
      }

      const settings = await settingsRepo.get();
      const clientId = getEffectiveGoogleClientId(settings.cloudSync);

      if (!clientId) {
        if (!options.silent) {
          toast.error(
            'Configura tu Google OAuth Client ID en Ajustes > Google Drive.',
          );
        }
        return null;
      }

      isSyncingRef.current = true;
      setStatus('syncing');
      setLastError(null);
      setProgressMessage('Autorizando con Google Drive...');

      try {
        const token = await requestGoogleAccessToken(clientId, {
          interactive: options.interactive ?? true,
          forceConsent: options.forceConsent ?? false,
        });
        setHasActiveToken(true);

        if (!settings.cloudSync.connectedEmail) {
          const email = await fetchGoogleUserEmail(token);
          if (email) {
            await settingsRepo.update({ cloudSync: { connectedEmail: email } });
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
              ? `Google Drive sincronizado (${details.join(', ')}).`
              : 'Google Drive sincronizado al día.',
          );
        }

        return summary;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Error al sincronizar con Google Drive.';

        if (message.includes('expiró') || message.includes('401')) {
          clearCachedGoogleToken();
          setHasActiveToken(false);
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
    [refreshConfig],
  );

  const connectAndSync = useCallback(async () => {
    return executeSync({ interactive: true, forceConsent: true, silent: false });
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

  const disconnect = useCallback(async () => {
    const settings = await settingsRepo.get();
    const clientId = getEffectiveGoogleClientId(settings.cloudSync);
    const token = clientId ? getCachedGoogleToken(clientId) : null;
    await revokeGoogleAccess(token);

    await settingsRepo.update({
      cloudSync: {
        connectedEmail: undefined,
        rootFolderId: undefined,
        lastSyncedAt: undefined,
      },
    });

    setHasActiveToken(false);
    setStatus('idle');
    setLastError(null);
    await refreshConfig();
    toast.success('Cuenta de Google Drive desconectada.');
  }, [refreshConfig]);

  // Debounced background auto-sync when local IndexedDB changes and user has an active token
  useEffect(() => {
    const scheduleAutoSync = () => {
      if (!cloudSync.autoSync || !hasActiveToken || !navigator.onLine) return;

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
  }, [cloudSync.autoSync, hasActiveToken, executeSync]);

  const isConfigured = Boolean(getEffectiveGoogleClientId(cloudSync));

  return (
    <GoogleDriveSyncContext.Provider
      value={{
        isConfigured,
        hasActiveToken,
        status,
        progressMessage,
        lastError,
        cloudSync,
        connectAndSync,
        syncNow,
        disconnect,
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
