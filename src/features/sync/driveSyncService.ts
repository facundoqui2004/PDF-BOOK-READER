import { db } from '@/db/db';
import { settingsRepo } from '@/db/repositories/settings.repo';
import type {
  DocumentRecord,
  FitMode,
  FolderRecord,
  HighlightLabels,
  HighlightRecord,
  ThemeMode,
  TranslationProviderId,
  ViewMode,
} from '@/db/types';
import {
  deleteDriveFile,
  downloadDriveBlob,
  downloadDriveJson,
  ensureDriveContainer,
  listFilesInFolder,
  uploadDriveFile,
} from './googleDriveApi';

const STATE_FILE_NAME = 'folio-sync-state.json';

/** Metadatos que viajan a Drive. `fromDrive` es solo local y nunca se sube. */
type SyncedDocumentMeta = Omit<DocumentRecord, 'coverBlob' | 'fromDrive'>;

interface SyncedPreferences {
  updatedAt: number;
  theme: ThemeMode;
  defaultZoom: number;
  defaultFitMode: FitMode;
  defaultViewMode?: ViewMode;
  highlightLabels?: HighlightLabels;
  translationProvider: TranslationProviderId;
  sourceLang: string;
  targetLang: string;
  libreTranslateUrl: string;
}

interface RemoteSyncState {
  schemaVersion: 1;
  updatedAt: number;
  documents: SyncedDocumentMeta[];
  highlights: HighlightRecord[];
  folders?: FolderRecord[];
  deletedDocumentIds: Record<string, number>;
  deletedHighlightIds: Record<string, number>;
  deletedFolderIds?: Record<string, number>;
  preferences?: SyncedPreferences;
}

export interface SyncSummary {
  uploadedPdfs: number;
  downloadedPdfs: number;
  deletedRemotePdfs: number;
  totalDocuments: number;
  totalHighlights: number;
  rootFolderId: string;
  syncedAt: number;
}

function stripCoverBlob(doc: DocumentRecord): SyncedDocumentMeta {
  const { coverBlob: _cover, fromDrive: _fromDrive, ...rest } = doc;
  return rest;
}

/** Conserva el driveFileId si cualquiera de los dos lados lo tiene. */
function pickDriveFileId(
  local: DocumentRecord | undefined,
  remote: SyncedDocumentMeta | undefined,
): string | undefined {
  return local?.driveFileId ?? remote?.driveFileId;
}

export async function runGoogleDriveSync(
  accessToken: string,
  folderName: string,
  onProgress?: (message: string) => void,
): Promise<SyncSummary> {
  onProgress?.('Conectando con tu contenedor en Google Drive...');
  const container = await ensureDriveContainer(accessToken, folderName);

  // List files in root, pdfs, and covers in parallel
  onProgress?.('Leyendo contenido del contenedor...');
  const [rootFiles, pdfFiles, coverFiles] = await Promise.all([
    listFilesInFolder(accessToken, container.rootFolderId),
    listFilesInFolder(accessToken, container.pdfsFolderId),
    listFilesInFolder(accessToken, container.coversFolderId),
  ]);

  const stateFileMeta = rootFiles.find((f) => f.name === STATE_FILE_NAME);
  const remotePdfMap = new Map(pdfFiles.map((f) => [f.name, f]));
  const remoteCoverMap = new Map(coverFiles.map((f) => [f.name, f]));

  let remoteState: RemoteSyncState | null = null;
  if (stateFileMeta) {
    try {
      remoteState = await downloadDriveJson<RemoteSyncState>(
        accessToken,
        stateFileMeta.id,
      );
    } catch {
      remoteState = null;
    }
  }

  // Load local Dexie state
  const [
    localDocs,
    localHighlights,
    localFolders,
    localTombstones,
    localSettings,
  ] = await Promise.all([
    db.documents.toArray(),
    db.highlights.toArray(),
    db.folders.toArray(),
    db.syncTombstones.toArray(),
    settingsRepo.get(),
  ]);

  // 1. Merge tombstones (latest deletion wins)
  const mergedDeletedDocs: Record<string, number> = {
    ...(remoteState?.deletedDocumentIds ?? {}),
  };
  const mergedDeletedHighlights: Record<string, number> = {
    ...(remoteState?.deletedHighlightIds ?? {}),
  };
  const mergedDeletedFolders: Record<string, number> = {
    ...(remoteState?.deletedFolderIds ?? {}),
  };

  for (const t of localTombstones) {
    if (t.entityType === 'document') {
      mergedDeletedDocs[t.id] = Math.max(
        mergedDeletedDocs[t.id] ?? 0,
        t.deletedAt,
      );
    } else if (t.entityType === 'folder') {
      mergedDeletedFolders[t.id] = Math.max(
        mergedDeletedFolders[t.id] ?? 0,
        t.deletedAt,
      );
    } else {
      mergedDeletedHighlights[t.id] = Math.max(
        mergedDeletedHighlights[t.id] ?? 0,
        t.deletedAt,
      );
    }
  }

  // 1b. Merge folders (updatedAt wins unless deleted after updatedAt)
  const localFolderMap = new Map(localFolders.map((f) => [f.id, f]));
  const remoteFolderMap = new Map(
    (remoteState?.folders ?? []).map((f) => [f.id, f]),
  );
  const allFolderIds = new Set([
    ...localFolderMap.keys(),
    ...remoteFolderMap.keys(),
  ]);

  const mergedFolders: FolderRecord[] = [];
  const foldersToDeleteLocally: string[] = [];

  for (const fId of allFolderIds) {
    const localF = localFolderMap.get(fId);
    const remoteF = remoteFolderMap.get(fId);
    const candidate =
      localF && remoteF
        ? localF.updatedAt >= remoteF.updatedAt
          ? localF
          : remoteF
        : (localF ?? remoteF);

    if (!candidate) continue;

    const deletedAt = mergedDeletedFolders[fId] ?? 0;
    if (deletedAt > candidate.updatedAt) {
      if (localF) foldersToDeleteLocally.push(fId);
      continue;
    }

    mergedFolders.push(candidate);
  }
  const validFolderIds = new Set(mergedFolders.map((f) => f.id));

  // 2. Merge documents (lastOpenedAt wins unless deleted after lastOpenedAt)
  const localDocMap = new Map(localDocs.map((d) => [d.id, d]));
  const remoteDocMap = new Map(
    (remoteState?.documents ?? []).map((d) => [d.id, d]),
  );
  const allDocIds = new Set([...localDocMap.keys(), ...remoteDocMap.keys()]);

  const mergedDocs: SyncedDocumentMeta[] = [];
  const docsToDeleteLocally: string[] = [];
  const docsToDownload: SyncedDocumentMeta[] = [];
  const docsToUpload: DocumentRecord[] = [];
  let deletedRemotePdfs = 0;

  for (const id of allDocIds) {
    const localDoc = localDocMap.get(id);
    const remoteDoc = remoteDocMap.get(id);
    const deletedAt = mergedDeletedDocs[id] ?? 0;

    const latestActiveTs = Math.max(
      localDoc?.lastOpenedAt ?? 0,
      remoteDoc?.lastOpenedAt ?? 0,
    );

    if (deletedAt > latestActiveTs) {
      if (localDoc) {
        docsToDeleteLocally.push(id);
      }
      const remotePdf = remotePdfMap.get(`${id}.pdf`);
      if (remotePdf) {
        await deleteDriveFile(accessToken, remotePdf.id);
        deletedRemotePdfs += 1;
      }
      const remoteCover = remoteCoverMap.get(`${id}.webp`);
      if (remoteCover) {
        await deleteDriveFile(accessToken, remoteCover.id);
      }
      continue;
    }

    if (localDoc && remoteDoc) {
      const winner =
        localDoc.lastOpenedAt >= remoteDoc.lastOpenedAt
          ? stripCoverBlob(localDoc)
          : remoteDoc;
      // The summary has its own timestamp: opening the PDF on another device
      // must not discard a summary written here, or vice versa.
      const summarySource =
        (localDoc.summaryUpdatedAt ?? 0) >= (remoteDoc.summaryUpdatedAt ?? 0)
          ? localDoc
          : remoteDoc;
      const driveFileId = pickDriveFileId(localDoc, remoteDoc);
      mergedDocs.push({
        ...winner,
        summary: summarySource.summary,
        summaryUpdatedAt: summarySource.summaryUpdatedAt,
        ...(driveFileId ? { driveFileId } : {}),
      });

      // Ensure remote binary exists
      if (!remotePdfMap.has(`${id}.pdf`)) {
        docsToUpload.push(localDoc);
      }
      // Ensure local binary exists
      const localBlob = await db.documentFiles.get(id);
      if (!localBlob && remotePdfMap.has(`${id}.pdf`)) {
        docsToDownload.push(winner);
      }
    } else if (localDoc) {
      mergedDocs.push(stripCoverBlob(localDoc));
      if (!remotePdfMap.has(`${id}.pdf`)) {
        docsToUpload.push(localDoc);
      }
    } else if (remoteDoc) {
      mergedDocs.push(remoteDoc);
      docsToDownload.push(remoteDoc);
    }
  }

  // 3. Upload missing local PDFs & covers to Drive
  let uploadedPdfs = 0;
  for (let i = 0; i < docsToUpload.length; i++) {
    const doc = docsToUpload[i];
    onProgress?.(
      `Subiendo "${doc.title}" (${i + 1}/${docsToUpload.length})...`,
    );

    const fileRec = await db.documentFiles.get(doc.id);
    if (fileRec?.blob) {
      await uploadDriveFile(accessToken, {
        name: `${doc.id}.pdf`,
        mimeType: 'application/pdf',
        parentId: container.pdfsFolderId,
        content: fileRec.blob,
      });
      uploadedPdfs += 1;
    }

    if (doc.coverBlob && !remoteCoverMap.has(`${doc.id}.webp`)) {
      await uploadDriveFile(accessToken, {
        name: `${doc.id}.webp`,
        mimeType: 'image/webp',
        parentId: container.coversFolderId,
        content: doc.coverBlob,
      });
    }
  }

  // 4. Download missing remote PDFs & covers to local IndexedDB
  let downloadedPdfs = 0;
  const downloadedCovers = new Map<string, Blob>();
  const downloadedDocIds = new Set<string>();
  for (let i = 0; i < docsToDownload.length; i++) {
    const doc = docsToDownload[i];
    const remotePdf = remotePdfMap.get(`${doc.id}.pdf`);
    if (!remotePdf) continue;

    onProgress?.(
      `Descargando "${doc.title}" (${i + 1}/${docsToDownload.length})...`,
    );

    const pdfBlob = await downloadDriveBlob(accessToken, remotePdf.id);
    await db.documentFiles.put({ id: doc.id, blob: pdfBlob });
    downloadedPdfs += 1;
    downloadedDocIds.add(doc.id);

    const remoteCover = remoteCoverMap.get(`${doc.id}.webp`);
    if (remoteCover) {
      try {
        const coverBlob = await downloadDriveBlob(accessToken, remoteCover.id);
        downloadedCovers.set(doc.id, coverBlob);
      } catch {
        // Cover is optional
      }
    }
  }

  // 5. Merge highlights (updatedAt wins unless deleted after updatedAt or parent doc deleted)
  const validDocIds = new Set(mergedDocs.map((d) => d.id));
  const localHighlightMap = new Map(localHighlights.map((h) => [h.id, h]));
  const remoteHighlightMap = new Map(
    (remoteState?.highlights ?? []).map((h) => [h.id, h]),
  );
  const allHighlightIds = new Set([
    ...localHighlightMap.keys(),
    ...remoteHighlightMap.keys(),
  ]);

  const mergedHighlights: HighlightRecord[] = [];
  const highlightsToDeleteLocally: string[] = [];

  for (const hId of allHighlightIds) {
    const localH = localHighlightMap.get(hId);
    const remoteH = remoteHighlightMap.get(hId);
    const candidate =
      localH && remoteH
        ? localH.updatedAt >= remoteH.updatedAt
          ? localH
          : remoteH
        : (localH ?? remoteH);

    if (!candidate) continue;

    const deletedAt = mergedDeletedHighlights[hId] ?? 0;
    if (
      deletedAt > candidate.updatedAt ||
      !validDocIds.has(candidate.documentId)
    ) {
      if (localH) highlightsToDeleteLocally.push(hId);
      continue;
    }

    mergedHighlights.push(candidate);
  }

  // Sanitize folder references on merged documents in case a folder was deleted
  const sanitizedMergedDocs: SyncedDocumentMeta[] = mergedDocs.map((doc) =>
    doc.folderId && !validFolderIds.has(doc.folderId)
      ? { ...doc, folderId: undefined }
      : doc,
  );

  // 6. Apply merged state atomically to local IndexedDB
  onProgress?.('Actualizando biblioteca local...');
  await db.transaction(
    'rw',
    [db.documents, db.documentFiles, db.highlights, db.folders, db.syncTombstones],
    async () => {
      for (const delDocId of docsToDeleteLocally) {
        await db.documents.delete(delDocId);
        await db.documentFiles.delete(delDocId);
        await db.highlights.where('documentId').equals(delDocId).delete();
      }

      if (highlightsToDeleteLocally.length > 0) {
        await db.highlights.bulkDelete(highlightsToDeleteLocally);
      }

      if (foldersToDeleteLocally.length > 0) {
        await db.folders.bulkDelete(foldersToDeleteLocally);
      }

      if (mergedFolders.length > 0) {
        await db.folders.bulkPut(mergedFolders);
      }

      const docsToPut: DocumentRecord[] = sanitizedMergedDocs.map((meta) => {
        // fromDrive es local: lo recalculamos según cómo llegó el documento a este equipo
        const wasDownloaded = downloadedDocIds.has(meta.id);
        const keepsFromDrive = localDocMap.get(meta.id)?.fromDrive === true;
        return {
          ...meta,
          coverBlob:
            downloadedCovers.get(meta.id) ?? localDocMap.get(meta.id)?.coverBlob,
          ...(wasDownloaded || keepsFromDrive ? { fromDrive: true } : {}),
        };
      });
      if (docsToPut.length > 0) {
        await db.documents.bulkPut(docsToPut);
      }

      if (mergedHighlights.length > 0) {
        await db.highlights.bulkPut(mergedHighlights);
      }
    },
  );

  // 7. Merge non-secret preferences (never upload DeepL API key to cloud JSON)
  const syncedAt = Date.now();
  const nextPreferences: SyncedPreferences = {
    updatedAt: syncedAt,
    theme: localSettings.theme,
    defaultZoom: localSettings.defaultZoom,
    defaultFitMode: localSettings.defaultFitMode,
    defaultViewMode: localSettings.defaultViewMode,
    highlightLabels: localSettings.highlightLabels,
    translationProvider: localSettings.translation.provider,
    sourceLang: localSettings.translation.sourceLang,
    targetLang: localSettings.translation.targetLang,
    libreTranslateUrl: localSettings.translation.libreTranslateUrl,
  };

  if (
    remoteState?.preferences &&
    remoteState.preferences.updatedAt > (localSettings.cloudSync.lastSyncedAt ?? 0) &&
    localDocs.length === 0
  ) {
    // Fresh device bootstrap: adopt remote reading/translation preferences
    await settingsRepo.update({
      theme: remoteState.preferences.theme,
      defaultZoom: remoteState.preferences.defaultZoom,
      defaultFitMode: remoteState.preferences.defaultFitMode,
      ...(remoteState.preferences.defaultViewMode
        ? { defaultViewMode: remoteState.preferences.defaultViewMode }
        : {}),
      ...(remoteState.preferences.highlightLabels
        ? { highlightLabels: remoteState.preferences.highlightLabels }
        : {}),
      translation: {
        provider: remoteState.preferences.translationProvider,
        sourceLang: remoteState.preferences.sourceLang,
        targetLang: remoteState.preferences.targetLang,
        libreTranslateUrl: remoteState.preferences.libreTranslateUrl,
      },
    });
  }

  // 8. Upload updated sync state manifest to Drive container
  onProgress?.('Guardando índice en Google Drive...');
  const nextRemoteState: RemoteSyncState = {
    schemaVersion: 1,
    updatedAt: syncedAt,
    documents: sanitizedMergedDocs,
    highlights: mergedHighlights,
    folders: mergedFolders,
    deletedDocumentIds: mergedDeletedDocs,
    deletedHighlightIds: mergedDeletedHighlights,
    deletedFolderIds: mergedDeletedFolders,
    preferences: nextPreferences,
  };

  await uploadDriveFile(accessToken, {
    name: STATE_FILE_NAME,
    mimeType: 'application/json',
    parentId: container.rootFolderId,
    content: JSON.stringify(nextRemoteState, null, 2),
    existingFileId: stateFileMeta?.id,
  });

  await settingsRepo.update({
    cloudSync: {
      rootFolderId: container.rootFolderId,
      lastSyncedAt: syncedAt,
    },
  });

  return {
    uploadedPdfs,
    downloadedPdfs,
    deletedRemotePdfs,
    totalDocuments: mergedDocs.length,
    totalHighlights: mergedHighlights.length,
    rootFolderId: container.rootFolderId,
    syncedAt,
  };
}
