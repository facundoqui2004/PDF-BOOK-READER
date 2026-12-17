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
import { documentsRepo } from '@/db/repositories/documents.repo';
import {
  getGoogleApiKey,
  getGoogleAppId,
  getGoogleClientId,
  settingsRepo,
} from '@/db/repositories/settings.repo';
import type { CloudSyncSettings } from '@/db/types';
import { BRAND } from '@/lib/brand';
import { clearAllLocalData } from '@/lib/clearLocalData';
import { runGoogleDriveSync, type SyncSummary } from './driveSyncService';
import {
  cachedTokenHasDrive,
  clearCachedGoogleToken,
  getCachedGoogleToken,
  getCachedGoogleTokenInfo,
  GOOGLE_TOKEN_STORAGE_KEY,
  GoogleAuthError,
  isGoogleAuthError,
  preloadGoogleIdentityScript,
  requestGoogleAccessToken,
  revokeGoogleAccess,
} from './googleAuth';
import {
  createGoogleDoc,
  fetchGoogleUserProfile,
  findOrCreateFolder,
  getDriveFileMeta,
} from './googleDriveApi';
import {
  downloadDrivePdf,
  openDrivePicker,
  preloadDrivePicker,
  type DrivePickedFile,
  type PickedDriveFile,
} from './drivePicker';
import {
  DrivePermissionDialog,
  type DrivePermissionDecision,
} from './components/DrivePermissionDialog';

export type { DrivePickedFile } from './drivePicker';

export type SyncStatus = 'idle' | 'syncing' | 'error';

export interface GoogleDriveSyncContextValue {
  /** Hay Client ID configurado (si no, la app funciona 100% local). */
  isConfigured: boolean;
  /** Hay un token de Google guardado y vigente (identidad, con o sin Drive). */
  isSignedIn: boolean;
  /** El token vigente incluye drive.file: se puede abrir y guardar en Drive. */
  hasDriveAccess: boolean;
  /** Client ID, API key y App ID configurados: se puede usar pickFromDrive. */
  isPickerConfigured: boolean;
  status: SyncStatus;
  progressMessage: string | null;
  lastError: string | null;
  cloudSync: CloudSyncSettings;
  /** Pide solo identidad. Sincroniza únicamente si Drive ya estaba habilitado. */
  signInWithGoogle: () => Promise<SyncSummary | null>;
  /** Sincroniza. Con interactive=true puede pedir el permiso de Drive. */
  syncNow: (options?: {
    interactive?: boolean;
    silent?: boolean;
  }) => Promise<SyncSummary | null>;
  setAutoSync: (enabled: boolean) => Promise<void>;
  /** Cierra sesión y revoca el token en Google. Los datos locales se mantienen. */
  signOut: () => Promise<void>;
  refreshConfig: () => Promise<void>;
  /** Abre el selector de Google Drive y devuelve los PDF elegidos ya descargados. */
  pickFromDrive: () => Promise<DrivePickedFile[]>;
  /**
   * Crea un Google Doc con el HTML dado en la carpeta de Folio de Drive.
   * Devuelve la URL del documento, o null si no se pudo (muestra el error por toast).
   * No muestra toast de éxito: lo muestra quien llama.
   */
  exportToGoogleDocs: (doc: { title: string; html: string }) => Promise<string | null>;
  /** Cierra sesión y borra de este dispositivo los documentos que vinieron de Drive. Devuelve cuántos. */
  disconnectAndClearDriveData: () => Promise<number>;
  /** Revoca el token y borra toda la base local (recarga la app). */
  clearAllData: () => Promise<void>;
}

const GoogleDriveSyncContext =
  createContext<GoogleDriveSyncContextValue | null>(null);

const AUTO_SYNC_DEBOUNCE_MS = 4500;
const PROACTIVE_RENEW_BEFORE_EXPIRY_MS = 4 * 60_000;
const NOT_CONFIGURED_MESSAGE =
  'Falta configurar VITE_GOOGLE_CLIENT_ID en las variables de entorno de Vercel o .env.';
const OFFLINE_MESSAGE = 'Sin conexión a internet para sincronizar con Google.';
const REVOKE_WARNING = `Cerramos la sesión en ${BRAND.name}, pero no pudimos revocar el permiso en Google (sin conexión o sesión vencida). Podés quitarlo en https://myaccount.google.com/permissions.`;

/** Drive ya estaba habilitado: permiso concedido, o usuario existente de versiones anteriores. */
function hasUsedDrive(cs: CloudSyncSettings): boolean {
  return cs.driveEnabled === true || Boolean(cs.lastSyncedAt || cs.rootFolderId);
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function summaryMessage(summary: SyncSummary): string {
  const details: string[] = [];
  if (summary.uploadedPdfs > 0) details.push(`${summary.uploadedPdfs} subido(s)`);
  if (summary.downloadedPdfs > 0) {
    details.push(`${summary.downloadedPdfs} descargado(s)`);
  }
  return details.length > 0
    ? `Sincronizado con Google Drive (${details.join(', ')}).`
    : 'Tu biblioteca está sincronizada con Google Drive.';
}

export function GoogleDriveSyncProvider({ children }: { children: ReactNode }) {
  const clientId = getGoogleClientId();
  const apiKey = getGoogleApiKey();
  const appId = getGoogleAppId();
  const isPickerConfigured = Boolean(clientId && apiKey && appId);

  const [cloudSync, setCloudSync] = useState<CloudSyncSettings>({
    folderName: BRAND.driveFolderName,
    autoSync: true,
  });
  // Ref para leer la configuración dentro de gestos del usuario sin esperar a IndexedDB
  const cloudSyncRef = useRef<CloudSyncSettings>(cloudSync);
  const [isSignedIn, setIsSignedIn] = useState(() =>
    Boolean(clientId && getCachedGoogleToken(clientId)),
  );
  const [hasDriveAccess, setHasDriveAccess] = useState(() =>
    Boolean(clientId && cachedTokenHasDrive(clientId)),
  );
  const [tokenVersion, setTokenVersion] = useState(0);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [progressMessage, setProgressMessage] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [isDrivePromptOpen, setDrivePromptOpen] = useState(false);

  const isSyncingRef = useRef(false);
  const isRenewingRef = useRef(false);
  const autoSyncTimerRef = useRef<number | null>(null);
  const drivePromptResolverRef = useRef<
    ((decision: DrivePermissionDecision) => void) | null
  >(null);

  const commitCloudSync = useCallback((next: CloudSyncSettings) => {
    cloudSyncRef.current = next;
    setCloudSync(next);
  }, []);

  const refreshAuthState = useCallback(() => {
    const info = clientId ? getCachedGoogleTokenInfo(clientId) : null;
    setIsSignedIn(Boolean(info));
    setHasDriveAccess(Boolean(info?.hasDrive));
    setTokenVersion((v) => v + 1);
  }, [clientId]);

  const refreshConfig = useCallback(async () => {
    const settings = await settingsRepo.get();
    commitCloudSync(settings.cloudSync);
    refreshAuthState();
  }, [commitCloudSync, refreshAuthState]);

  useEffect(() => {
    let active = true;
    settingsRepo.get().then((settings) => {
      if (!active) return;
      commitCloudSync(settings.cloudSync);
      refreshAuthState();
    });
    return () => {
      active = false;
    };
  }, [commitCloudSync, refreshAuthState]);

  // Precarga de Google solo si hay Client ID: sin él no se carga nada de Google.
  useEffect(() => {
    if (!clientId || !navigator.onLine) return;
    preloadGoogleIdentityScript();
    if (isPickerConfigured) preloadDrivePicker();
  }, [clientId, isPickerConfigured]);

  // Diálogo de permiso de Drive: una promesa que se resuelve con la decisión del usuario.
  const askDrivePermission = useCallback(
    () =>
      new Promise<DrivePermissionDecision>((resolve) => {
        drivePromptResolverRef.current?.('later');
        drivePromptResolverRef.current = resolve;
        setDrivePromptOpen(true);
      }),
    [],
  );

  const handleDrivePromptDecision = useCallback(
    (decision: DrivePermissionDecision) => {
      const resolve = drivePromptResolverRef.current;
      drivePromptResolverRef.current = null;
      setDrivePromptOpen(false);
      resolve?.(decision);
    },
    [],
  );

  // Si el provider se desmonta con el diálogo abierto, no dejamos la promesa colgada.
  useEffect(() => {
    return () => {
      drivePromptResolverRef.current?.('later');
      drivePromptResolverRef.current = null;
    };
  }, []);

  /** Renovación silenciosa (sin popup). Pide el nivel que el usuario ya habilitó. */
  const renewSilently = useCallback(async (): Promise<string | null> => {
    if (!clientId || isRenewingRef.current) return null;
    isRenewingRef.current = true;
    const cs = cloudSyncRef.current;
    try {
      return await requestGoogleAccessToken(clientId, {
        access: hasUsedDrive(cs) ? 'drive' : 'identity',
        interactive: false,
        forceRefresh: true,
        hint: cs.connectedEmail,
      });
    } catch {
      return null;
    } finally {
      isRenewingRef.current = false;
      refreshAuthState();
    }
  }, [clientId, refreshAuthState]);

  /**
   * Devuelve un token con permiso de Drive. Sin interactive (auto-sync) solo
   * usa un token vigente: nunca abre el diálogo ni el popup, devuelve null.
   */
  const acquireDriveToken = useCallback(
    async (interactive: boolean): Promise<string | null> => {
      if (!clientId) throw new GoogleAuthError('not_configured');

      const cached = getCachedGoogleTokenInfo(clientId);
      if (cached?.hasDrive) return cached.accessToken;

      const current = cloudSyncRef.current;
      const enabled = hasUsedDrive(current);

      if (!interactive) return null;

      if (!enabled) {
        const decision = await askDrivePermission();
        if (decision !== 'continue') return null;
      }

      let token: string;
      try {
        token = await requestGoogleAccessToken(clientId, {
          access: 'drive',
          interactive: true,
          hint: current.connectedEmail,
        });
      } finally {
        refreshAuthState();
      }

      if (!hasUsedDrive(cloudSyncRef.current)) {
        const next = await settingsRepo.update({
          cloudSync: { driveEnabled: true },
        });
        commitCloudSync(next.cloudSync);
      }
      return token;
    },
    [clientId, askDrivePermission, commitCloudSync, refreshAuthState],
  );

  /**
   * Ante token vencido (code 'expired'): renovación silenciosa y UN reintento.
   * Si falla, el error llega al llamador con isSignedIn en false.
   */
  const withDriveRetry = useCallback(
    async <T,>(
      box: { token: string },
      op: (token: string) => Promise<T>,
    ): Promise<T> => {
      try {
        return await op(box.token);
      } catch (err) {
        if (!isGoogleAuthError(err, 'expired')) throw err;
        clearCachedGoogleToken();
        refreshAuthState();
        const fresh = await renewSilently();
        if (!fresh) throw err;
        box.token = fresh;
        return op(fresh);
      }
    },
    [refreshAuthState, renewSilently],
  );

  /** Perfil (siempre que falte) + sincronización completa con Drive. */
  const syncWithToken = useCallback(async (token: string) => {
    const settings = await settingsRepo.get();
    if (!settings.cloudSync.connectedEmail || !settings.cloudSync.connectedName) {
      const profile = await fetchGoogleUserProfile(token);
      if (profile.email || profile.name || profile.picture) {
        await settingsRepo.update({
          cloudSync: {
            connectedEmail: profile.email ?? settings.cloudSync.connectedEmail,
            connectedName: profile.name ?? settings.cloudSync.connectedName,
            connectedPicture:
              profile.picture ?? settings.cloudSync.connectedPicture,
          },
        });
      }
    }
    return runGoogleDriveSync(
      token,
      settings.cloudSync.folderName || BRAND.driveFolderName,
      (msg) => setProgressMessage(msg),
    );
  }, []);

  /** Muestra el error de una operación. 'cancelled' no es error. */
  const handleFailure = useCallback(
    (err: unknown, silent: boolean): null => {
      if (isGoogleAuthError(err, 'cancelled')) {
        if (!silent) toast.info('Cancelaste la conexión con Google.');
        setStatus('idle');
        setProgressMessage(null);
        return null;
      }

      if (isGoogleAuthError(err, 'expired')) {
        clearCachedGoogleToken();
        refreshAuthState();
      }

      const message = errorMessage(
        err,
        'No se pudo completar la sincronización con Google.',
      );
      setStatus('error');
      setLastError(message);
      setProgressMessage(null);
      if (!silent) toast.error(message);
      return null;
    },
    [refreshAuthState],
  );

  const runSync = useCallback(
    async (options: {
      interactive: boolean;
      silent: boolean;
    }): Promise<SyncSummary | null> => {
      if (isSyncingRef.current) return null;

      if (!clientId) {
        if (!options.silent) toast.error(NOT_CONFIGURED_MESSAGE);
        return null;
      }

      if (!navigator.onLine) {
        if (!options.silent) toast.error(OFFLINE_MESSAGE);
        return null;
      }

      // Auto-sync sin token de Drive vigente: no hace nada y no muestra estado
      if (!options.interactive && !cachedTokenHasDrive(clientId)) return null;

      isSyncingRef.current = true;
      setStatus('syncing');
      setLastError(null);
      setProgressMessage('Conectando con Google Drive...');

      try {
        const first = await acquireDriveToken(options.interactive);
        if (!first) {
          setStatus('idle');
          setProgressMessage(null);
          return null;
        }

        const box = { token: first };
        const summary = await withDriveRetry(box, syncWithToken);
        await refreshConfig();
        setStatus('idle');
        setProgressMessage(null);
        if (!options.silent) toast.success(summaryMessage(summary));
        return summary;
      } catch (err) {
        return handleFailure(err, options.silent);
      } finally {
        isSyncingRef.current = false;
      }
    },
    [
      clientId,
      acquireDriveToken,
      withDriveRetry,
      syncWithToken,
      refreshConfig,
      handleFailure,
    ],
  );

  const signInWithGoogle = useCallback(async () => {
    if (!clientId) {
      toast.error(NOT_CONFIGURED_MESSAGE);
      return null;
    }
    if (!navigator.onLine) {
      toast.error(OFFLINE_MESSAGE);
      return null;
    }
    if (isSyncingRef.current) return null;

    isSyncingRef.current = true;
    setStatus('syncing');
    setLastError(null);
    setProgressMessage('Iniciando sesión con Google...');

    try {
      const current = cloudSyncRef.current;
      const alreadyUsedDrive = hasUsedDrive(current);

      // Identidad solo. Si Drive ya estaba habilitado, pide ambos permisos en un único popup.
      const token = alreadyUsedDrive
        ? await acquireDriveToken(true)
        : await requestGoogleAccessToken(clientId, {
            access: 'identity',
            interactive: true,
            hint: current.connectedEmail,
          });
      refreshAuthState();
      if (!token) {
        setStatus('idle');
        setProgressMessage(null);
        return null;
      }

      // El perfil se carga siempre: puede ser otra cuenta distinta a la recordada
      const profile = await fetchGoogleUserProfile(token);
      const latest = await settingsRepo.get();
      const next = await settingsRepo.update({
        cloudSync: {
          connectedEmail: profile.email ?? latest.cloudSync.connectedEmail,
          connectedName: profile.name ?? latest.cloudSync.connectedName,
          connectedPicture:
            profile.picture ?? latest.cloudSync.connectedPicture,
        },
      });
      commitCloudSync(next.cloudSync);

      if (alreadyUsedDrive) {
        const summary = await withDriveRetry({ token }, syncWithToken);
        await refreshConfig();
        setStatus('idle');
        setProgressMessage(null);
        toast.success(summaryMessage(summary));
        return summary;
      }

      setStatus('idle');
      setProgressMessage(null);
      toast.success(
        `Sesión iniciada${profile.name ? ` como ${profile.name}` : ''}. Para guardar tu biblioteca en Drive, usá "Sincronizar ahora".`,
      );
      return null;
    } catch (err) {
      return handleFailure(err, false);
    } finally {
      isSyncingRef.current = false;
    }
  }, [
    clientId,
    acquireDriveToken,
    commitCloudSync,
    handleFailure,
    refreshAuthState,
    refreshConfig,
    syncWithToken,
    withDriveRetry,
  ]);

  const syncNow = useCallback(
    async (options?: { interactive?: boolean; silent?: boolean }) =>
      runSync({
        interactive: options?.interactive ?? true,
        silent: options?.silent ?? false,
      }),
    [runSync],
  );

  const setAutoSync = useCallback(
    async (enabled: boolean) => {
      const next = await settingsRepo.update({ cloudSync: { autoSync: enabled } });
      commitCloudSync(next.cloudSync);
    },
    [commitCloudSync],
  );

  /** Revoca y limpia la sesión. Devuelve true si Google confirmó la revocación. */
  const closeSession = useCallback(async (): Promise<boolean> => {
    const token = clientId ? getCachedGoogleToken(clientId) : null;
    // Antes de revocar: un auto-sync que arranque durante el await no debe renovar la sesión
    cloudSyncRef.current = {
      ...cloudSyncRef.current,
      driveEnabled: undefined,
      lastSyncedAt: undefined,
      rootFolderId: undefined,
    };
    const revoked = await revokeGoogleAccess(token);

    const next = await settingsRepo.update({
      cloudSync: {
        connectedEmail: undefined,
        connectedName: undefined,
        connectedPicture: undefined,
        rootFolderId: undefined,
        lastSyncedAt: undefined,
        driveEnabled: undefined,
      },
    });
    commitCloudSync(next.cloudSync);
    refreshAuthState();
    setStatus('idle');
    setLastError(null);
    setProgressMessage(null);
    return revoked;
  }, [clientId, commitCloudSync, refreshAuthState]);

  const signOut = useCallback(async () => {
    const revoked = await closeSession();
    if (revoked) {
      toast.success('Sesión de Google cerrada.');
    } else {
      toast.warning(REVOKE_WARNING);
    }
  }, [closeSession]);

  const disconnectAndClearDriveData = useCallback(async (): Promise<number> => {
    if (isSyncingRef.current) {
      toast.info('Esperá a que termine la sincronización y volvé a intentarlo.');
      return 0;
    }

    // Bloquea cualquier sincronización mientras se desconecta y se borran los datos
    isSyncingRef.current = true;
    try {
      const revoked = await closeSession();
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }

      // Sin tombstones ni 'folio:local-change': no debe propagarse el borrado al Drive
      const removed = await documentsRepo.removeDriveDocumentsFromDevice();
      const removedText = `Se quitaron ${removed} documento(s) de este dispositivo. Siguen en tu Drive.`;
      if (revoked) {
        toast.success(`Desconectado de Google Drive. ${removedText}`);
      } else {
        toast.warning(`${removedText} ${REVOKE_WARNING}`);
      }
      return removed;
    } finally {
      isSyncingRef.current = false;
    }
  }, [closeSession]);

  const clearAllData = useCallback(async () => {
    const token = clientId ? getCachedGoogleToken(clientId) : null;
    await revokeGoogleAccess(token);
    await clearAllLocalData();
  }, [clientId]);

  const showPickerError = useCallback((err: unknown) => {
    if (isGoogleAuthError(err, 'cancelled')) {
      toast.info('Cancelaste la conexión con Google.');
      return;
    }
    toast.error(
      errorMessage(err, 'No se pudo abrir Google Drive. Probá de nuevo.'),
    );
  }, []);

  const pickFromDrive = useCallback(async (): Promise<DrivePickedFile[]> => {
    if (!clientId || !apiKey || !appId) {
      toast.error(
        'Abrir desde Drive no está configurado en este despliegue (faltan VITE_GOOGLE_CLIENT_ID, VITE_GOOGLE_API_KEY o VITE_GOOGLE_APP_ID).',
      );
      return [];
    }
    if (!navigator.onLine) {
      toast.error(OFFLINE_MESSAGE);
      return [];
    }

    let token: string | null;
    try {
      token = await acquireDriveToken(true);
    } catch (err) {
      showPickerError(err);
      return [];
    }
    if (!token) return [];

    let picked: PickedDriveFile[];
    try {
      picked = await openDrivePicker({ accessToken: token, apiKey, appId });
    } catch (err) {
      showPickerError(err);
      return [];
    }
    if (picked.length === 0) return [];

    const box = { token };
    const toDownload: PickedDriveFile[] = [];
    for (const item of picked) {
      let mimeType = item.mimeType;
      if (!mimeType) {
        try {
          mimeType = (await getDriveFileMeta(box.token, item.id)).mimeType;
        } catch {
          // Si no se puede leer, se intenta descargar igual
        }
      }
      if (mimeType && mimeType !== 'application/pdf') {
        toast.info(`"${item.name}" no es un PDF. Elegí archivos PDF.`);
        continue;
      }

      const already = await documentsRepo.findByDriveFileId(item.id);
      if (already) {
        toast.info(`"${item.name}" ya estaba en tu biblioteca.`);
        continue;
      }
      toDownload.push(item);
    }

    const results: DrivePickedFile[] = [];
    const toastId = toast.loading('Preparando archivos de Drive...');
    for (let i = 0; i < toDownload.length; i++) {
      const item = toDownload[i];
      const label = `Descargando "${item.name}" (${i + 1}/${toDownload.length})...`;
      setProgressMessage(label);
      toast.loading(label, { id: toastId });
      try {
        const file = await withDriveRetry(box, (t) =>
          downloadDrivePdf(t, item.id, item.name),
        );
        results.push({ file, driveFileId: item.id });
      } catch (err) {
        toast.error(
          `No se pudo descargar "${item.name}". ${errorMessage(err, 'Probá de nuevo.')}`,
        );
        // Sin sesión o sin conexión, los demás archivos también fallarían
        if (
          isGoogleAuthError(err, 'expired') ||
          isGoogleAuthError(err, 'offline')
        ) {
          break;
        }
      }
    }
    toast.dismiss(toastId);
    setProgressMessage(null);
    return results;
  }, [
    clientId,
    apiKey,
    appId,
    acquireDriveToken,
    showPickerError,
    withDriveRetry,
  ]);

  const exportToGoogleDocs = useCallback(
    async (doc: { title: string; html: string }): Promise<string | null> => {
      if (!clientId) {
        toast.error(NOT_CONFIGURED_MESSAGE);
        return null;
      }
      if (!navigator.onLine) {
        toast.error(OFFLINE_MESSAGE);
        return null;
      }

      let token: string | null;
      try {
        token = await acquireDriveToken(true);
      } catch (err) {
        if (isGoogleAuthError(err, 'cancelled')) {
          toast.info('Cancelaste la conexión con Google.');
        } else if (isGoogleAuthError(err, 'offline')) {
          toast.error(OFFLINE_MESSAGE);
        } else {
          toast.error(
            errorMessage(err, 'No se pudo conectar con Google Drive. Probá de nuevo.'),
          );
        }
        return null;
      }
      if (!token) return null;

      const box = { token };
      const folderName = cloudSyncRef.current.folderName || BRAND.driveFolderName;
      setProgressMessage('Creando documento en Google Docs...');
      try {
        // Reintentar es seguro: un 401 ocurre antes de crear el documento.
        const created = await withDriveRetry(box, async (t) => {
          const rootFolderId = await findOrCreateFolder(t, folderName);
          return createGoogleDoc(t, {
            title: doc.title,
            html: doc.html,
            parentId: rootFolderId,
          });
        });
        return created.url;
      } catch (err) {
        if (isGoogleAuthError(err, 'expired')) {
          clearCachedGoogleToken();
          refreshAuthState();
          toast.error('Tu sesión de Google venció. Volvé a intentarlo para conectarte de nuevo.');
        } else if (isGoogleAuthError(err, 'offline')) {
          toast.error(OFFLINE_MESSAGE);
        } else {
          toast.error(
            errorMessage(err, 'No se pudo exportar a Google Docs. Probá de nuevo.'),
          );
        }
        return null;
      } finally {
        setProgressMessage(null);
      }
    },
    [clientId, acquireDriveToken, withDriveRetry, refreshAuthState],
  );

  // Renovación proactiva antes de que venza el token, mientras la app está abierta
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
      if (!getCachedGoogleTokenInfo(clientId)) {
        refreshAuthState();
        return;
      }
      if (document.visibilityState === 'visible') {
        void renewSilently();
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [clientId, isSignedIn, tokenVersion, renewSilently, refreshAuthState]);

  // Mantener el estado sincronizado entre pestañas y al volver a la app
  useEffect(() => {
    if (!clientId) return;

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== GOOGLE_TOKEN_STORAGE_KEY && e.key !== null) return;
      refreshAuthState();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const info = getCachedGoogleTokenInfo(clientId);
      refreshAuthState();
      if (info && info.expiresAt - Date.now() <= PROACTIVE_RENEW_BEFORE_EXPIRY_MS) {
        void renewSilently();
      }
    };

    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clientId, refreshAuthState, renewSilently]);

  // Auto-sync al cambiar la base local. Solo con un token de Drive vigente: pedir otro abriría un popup.
  useEffect(() => {
    if (!clientId) return;

    const scheduleAutoSync = () => {
      const cs = cloudSyncRef.current;
      if (!cs.autoSync || !navigator.onLine) return;
      if (!cachedTokenHasDrive(clientId)) return;

      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
      }

      autoSyncTimerRef.current = window.setTimeout(() => {
        autoSyncTimerRef.current = null;
        void runSync({ interactive: false, silent: true });
      }, AUTO_SYNC_DEBOUNCE_MS);
    };

    window.addEventListener('folio:local-change', scheduleAutoSync);
    return () => {
      window.removeEventListener('folio:local-change', scheduleAutoSync);
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
    };
  }, [clientId, runSync]);

  return (
    <GoogleDriveSyncContext.Provider
      value={{
        isConfigured: Boolean(clientId),
        isSignedIn,
        hasDriveAccess,
        isPickerConfigured,
        status,
        progressMessage,
        lastError,
        cloudSync,
        signInWithGoogle,
        syncNow,
        setAutoSync,
        signOut,
        refreshConfig,
        pickFromDrive,
        exportToGoogleDocs,
        disconnectAndClearDriveData,
        clearAllData,
      }}
    >
      {children}
      <DrivePermissionDialog
        open={isDrivePromptOpen}
        onDecide={handleDrivePromptDecision}
      />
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
