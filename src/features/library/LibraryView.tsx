import { useCallback, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CloudDownload,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  Moon,
  MoreHorizontal,
  Pencil,
  ScrollText,
  Search,
  Settings,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '@/app/ThemeProvider';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { db } from '@/db/db';
import { documentsRepo } from '@/db/repositories/documents.repo';
import { foldersRepo } from '@/db/repositories/folders.repo';
import type { DocumentRecord, FolderRecord } from '@/db/types';
import { LegalLinks } from '@/features/public/LegalLinks';
import type { SettingsTabId } from '@/features/settings/SettingsDialog';
import { GoogleAccountButton } from '@/features/sync/components/GoogleAccountButton';
import { useGoogleDriveSync } from '@/features/sync/GoogleDriveSyncProvider';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/utils';
import { DocumentCard, FOLIO_DOC_DRAG_MIME } from './components/DocumentCard';
import { StorageIndicator } from './components/StorageIndicator';
import { useDocumentImport } from './hooks/useDocumentImport';

type SortOption = 'recent' | 'title' | 'progress';
type FolderFilter = 'all' | 'uncategorized' | string;

type FolderDialogState =
  | { type: 'create'; assignDoc?: DocumentRecord }
  | { type: 'rename'; folder: FolderRecord }
  | null;

interface LibraryViewProps {
  onOpenDocument: (documentId: string) => void;
  onOpenSettings?: (tab?: SettingsTabId) => void;
}

function isFileDragEvent(e: React.DragEvent): boolean {
  const types = Array.from(e.dataTransfer.types ?? []);
  return types.includes('Files') && !types.includes(FOLIO_DOC_DRAG_MIME);
}

interface OpenFromDriveButtonProps {
  /** Client ID, API key y App ID configurados. */
  available: boolean;
  busy: boolean;
  onOpen: () => void;
  /** En celular solo ícono (con aria-label); el texto aparece desde sm. */
  iconOnlyOnMobile?: boolean;
}

/**
 * Usa aria-disabled en vez de disabled: un botón disabled no dispara el tooltip
 * que explica por qué no está disponible.
 */
function OpenFromDriveButton({
  available,
  busy,
  onOpen,
  iconOnlyOnMobile = false,
}: OpenFromDriveButtonProps) {
  const blocked = !available || busy;
  const label = 'Abrir desde Google Drive';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={iconOnlyOnMobile ? label : undefined}
          aria-disabled={blocked || undefined}
          onClick={() => {
            if (!blocked) onOpen();
          }}
          className={cn(
            'gap-1.5',
            iconOnlyOnMobile && 'px-2 sm:px-3',
            blocked && 'cursor-not-allowed opacity-60',
          )}
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <CloudDownload className="size-4" />
          )}
          <span className={cn(iconOnlyOnMobile && 'hidden sm:inline')}>
            {label}
          </span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {available
          ? 'Elegí PDF de tu Google Drive para abrirlos en Folio.'
          : 'Abrir desde Google Drive no está configurado en esta instalación. Podés importar PDF desde tu equipo.'}
      </TooltipContent>
    </Tooltip>
  );
}

export function LibraryView({
  onOpenDocument,
  onOpenSettings,
}: LibraryViewProps) {
  const { theme, cycleTheme } = useTheme();
  const { importFiles, status: importStatus } = useDocumentImport();
  const { isPickerConfigured, pickFromDrive } = useGoogleDriveSync();
  const [isPickingDrive, setIsPickingDrive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [selectedFolder, setSelectedFolder] = useState<FolderFilter>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [dragOverFolderTarget, setDragOverFolderTarget] = useState<
    string | null
  >(null);
  const dragCounterRef = useRef(0);

  const [docToDelete, setDocToDelete] = useState<DocumentRecord | null>(null);
  const [docToRename, setDocToRename] = useState<DocumentRecord | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [folderDialog, setFolderDialog] = useState<FolderDialogState>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderToDelete, setFolderToDelete] = useState<FolderRecord | null>(
    null,
  );

  const documents = useLiveQuery(
    () => db.documents.orderBy('lastOpenedAt').reverse().toArray(),
    [],
    undefined,
  );

  const folders = useLiveQuery(() => foldersRepo.list(), [], []);

  const highlightCounts = useLiveQuery(async () => {
    const all = await db.highlights.toArray();
    const map = new Map<string, number>();
    for (const h of all) {
      map.set(h.documentId, (map.get(h.documentId) ?? 0) + 1);
    }
    return map;
  }, []);

  const folderMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders],
  );

  const activeFolder: FolderFilter =
    selectedFolder !== 'all' &&
    selectedFolder !== 'uncategorized' &&
    !folderMap.has(selectedFolder)
      ? 'all'
      : selectedFolder;

  const activeFolderRecord =
    activeFolder !== 'all' && activeFolder !== 'uncategorized'
      ? (folderMap.get(activeFolder) ?? null)
      : null;

  const { folderCounts, uncategorizedCount } = useMemo(() => {
    const counts = new Map<string, number>();
    let uncategorized = 0;
    for (const doc of documents ?? []) {
      if (doc.folderId && folderMap.has(doc.folderId)) {
        counts.set(doc.folderId, (counts.get(doc.folderId) ?? 0) + 1);
      } else {
        uncategorized += 1;
      }
    }
    return { folderCounts: counts, uncategorizedCount: uncategorized };
  }, [documents, folderMap]);

  const filteredDocuments = useMemo(() => {
    if (!documents) return [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = documents.filter((d) => {
      if (activeFolder === 'uncategorized') {
        if (d.folderId && folderMap.has(d.folderId)) return false;
      } else if (activeFolder !== 'all') {
        if (d.folderId !== activeFolder) return false;
      }

      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.fileName.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'title') {
      filtered.sort((a, b) => a.title.localeCompare(b.title, 'es'));
    } else if (sortBy === 'progress') {
      filtered.sort((a, b) => b.progress.percentage - a.progress.percentage);
    } else {
      filtered.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    }
    return filtered;
  }, [documents, searchQuery, sortBy, activeFolder, folderMap]);

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      const targetFolderId = activeFolderRecord?.id;
      await importFiles(
        files,
        targetFolderId ? { folderId: targetFolderId } : undefined,
      );
    },
    [importFiles, activeFolderRecord?.id],
  );

  const handleOpenFromDrive = useCallback(async () => {
    if (!isPickerConfigured || isPickingDrive) return;
    setIsPickingDrive(true);
    try {
      // pickFromDrive no lanza: los errores ya se muestran como toast
      const picked = await pickFromDrive();
      if (picked.length === 0) return;
      await importFiles(picked.map((item) => item.file), {
        folderId: activeFolderRecord?.id,
        driveFileIds: new Map(
          picked.map((item): [File, string] => [item.file, item.driveFileId]),
        ),
      });
    } finally {
      setIsPickingDrive(false);
    }
  }, [
    isPickerConfigured,
    isPickingDrive,
    pickFromDrive,
    importFiles,
    activeFolderRecord?.id,
  ]);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    if (!isFileDragEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!isFileDragEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!isFileDragEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      if (!isFileDragEvent(e)) return;
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current = 0;
      setIsDragging(false);
      if (e.dataTransfer.files?.length) {
        await handleImportFiles(e.dataTransfer.files);
      }
    },
    [handleImportFiles],
  );

  const handleMoveDocToFolder = useCallback(
    async (doc: DocumentRecord, folderId: string | undefined) => {
      if ((doc.folderId ?? undefined) === folderId) return;
      await documentsRepo.setFolder(doc.id, folderId);
      if (folderId) {
        const folderName = folderMap.get(folderId)?.name ?? 'la carpeta';
        toast.success(`"${doc.title}" movido a "${folderName}".`);
      } else {
        toast.success(`"${doc.title}" quitado de la carpeta.`);
      }
    },
    [folderMap],
  );

  const handleDropDocOnFolder = useCallback(
    async (e: React.DragEvent, targetFolderId: string | undefined) => {
      const docId = e.dataTransfer.getData(FOLIO_DOC_DRAG_MIME);
      setDragOverFolderTarget(null);
      if (!docId) return;
      e.preventDefault();
      e.stopPropagation();
      const doc = documents?.find((d) => d.id === docId);
      if (!doc) return;
      await handleMoveDocToFolder(doc, targetFolderId);
    },
    [documents, handleMoveDocToFolder],
  );

  const openCreateFolderDialog = (assignDoc?: DocumentRecord) => {
    setFolderNameInput('');
    setFolderDialog({ type: 'create', assignDoc });
  };

  const openRenameFolderDialog = (folder: FolderRecord) => {
    setFolderNameInput(folder.name);
    setFolderDialog({ type: 'rename', folder });
  };

  const handleSubmitFolderDialog = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = folderNameInput.trim();
    if (!folderDialog || !trimmed) return;

    if (folderDialog.type === 'create') {
      const created = await foldersRepo.create(trimmed);
      if (folderDialog.assignDoc) {
        await documentsRepo.setFolder(folderDialog.assignDoc.id, created.id);
        toast.success(
          `Carpeta "${created.name}" creada y "${folderDialog.assignDoc.title}" movido a ella.`,
        );
      } else {
        setSelectedFolder(created.id);
        toast.success(`Carpeta "${created.name}" creada.`);
      }
    } else {
      await foldersRepo.rename(folderDialog.folder.id, trimmed);
      toast.success(`Carpeta renombrada a "${trimmed}".`);
    }

    setFolderDialog(null);
    setFolderNameInput('');
  };

  const handleConfirmDeleteFolder = async () => {
    if (!folderToDelete) return;
    const name = folderToDelete.name;
    await foldersRepo.remove(folderToDelete.id);
    if (selectedFolder === folderToDelete.id) {
      setSelectedFolder('all');
    }
    setFolderToDelete(null);
    toast.success(
      `Carpeta "${name}" eliminada. Sus PDFs siguen disponibles en "Sin carpeta".`,
    );
  };

  const handleConfirmDelete = async () => {
    if (!docToDelete) return;
    const title = docToDelete.title;
    await documentsRepo.remove(docToDelete.id);
    setDocToDelete(null);
    toast.success(`"${title}" eliminado y espacio liberado.`);
  };

  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docToRename || !renameValue.trim()) return;
    await documentsRepo.rename(docToRename.id, renameValue.trim());
    setDocToRename(null);
    toast.success('Título actualizado.');
  };

  const ThemeIcon =
    theme === 'dark' ? Moon : theme === 'sepia' ? ScrollText : Sun;
  const themeLabel =
    theme === 'dark'
      ? 'Tema Oscuro'
      : theme === 'sepia'
        ? 'Tema Sepia'
        : 'Tema Claro';

  const hasLibraryContent =
    (documents && documents.length > 0) || folders.length > 0;

  return (
    <div
      className="relative flex min-h-screen flex-col bg-background text-foreground"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Hidden multi-PDF file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={async (e) => {
          if (e.target.files?.length) {
            await handleImportFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div>
              <h1>
                <BrandLogo size="sm" />
              </h1>
              <p className="mt-1 hidden text-xs leading-none sm:block text-muted-foreground">
                Biblioteca PDF local
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <StorageIndicator refreshTrigger={documents?.length ?? 0} />

            <GoogleAccountButton />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={cycleTheme}
                  aria-label={`Cambiar tema (actual: ${themeLabel})`}
                >
                  <ThemeIcon className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{themeLabel} (clic para cambiar)</TooltipContent>
            </Tooltip>

            {onOpenSettings && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onOpenSettings('reading')}
                    aria-label="Configuración"
                  >
                    <Settings className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Configuración</TooltipContent>
              </Tooltip>
            )}

            <OpenFromDriveButton
              iconOnlyOnMobile
              available={isPickerConfigured}
              busy={isPickingDrive}
              onOpen={() => void handleOpenFromDrive()}
            />

            <Button
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={importStatus.isImporting}
              aria-label="Importar PDF"
              className="gap-1.5 px-2 sm:px-3"
            >
              {importStatus.isImporting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              <span className="hidden sm:inline">Importar PDF</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
        {/* Import progress banner */}
        {importStatus.isImporting && (
          <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-sm shadow-xs">
            <Loader2 className="size-4 animate-spin text-primary shrink-0" />
            <span className="truncate">
              Procesando <strong>{importStatus.currentFileName}</strong> (
              {importStatus.processed + 1} de {importStatus.total})...
            </span>
          </div>
        )}

        {/* Folders filter bar (optional grouping) */}
        {hasLibraryContent && (
          <section
            aria-label="Carpetas de biblioteca"
            className="flex flex-wrap items-center gap-2"
          >
            <Button
              type="button"
              size="sm"
              variant={activeFolder === 'all' ? 'default' : 'outline'}
              className="h-8 gap-1.5 rounded-full px-3 text-xs"
              onClick={() => setSelectedFolder('all')}
            >
              <span>Todos</span>
              <span className="text-[11px] opacity-75 tabular-nums">
                {documents?.length ?? 0}
              </span>
            </Button>

            {folders.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant={
                  activeFolder === 'uncategorized' ? 'default' : 'outline'
                }
                className={`h-8 gap-1.5 rounded-full px-3 text-xs transition-all ${
                  dragOverFolderTarget === 'uncategorized'
                    ? 'ring-2 ring-primary bg-primary/10'
                    : ''
                }`}
                onClick={() => setSelectedFolder('uncategorized')}
                onDragOver={(e) => {
                  if (
                    Array.from(e.dataTransfer.types ?? []).includes(
                      FOLIO_DOC_DRAG_MIME,
                    )
                  ) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setDragOverFolderTarget('uncategorized');
                  }
                }}
                onDragLeave={() =>
                  setDragOverFolderTarget((prev) =>
                    prev === 'uncategorized' ? null : prev,
                  )
                }
                onDrop={(e) => void handleDropDocOnFolder(e, undefined)}
              >
                <span>Sin carpeta</span>
                <span className="text-[11px] opacity-75 tabular-nums">
                  {uncategorizedCount}
                </span>
              </Button>
            )}

            {folders.map((folder) => {
              const isSelected = activeFolder === folder.id;
              const isDropHover = dragOverFolderTarget === folder.id;
              const count = folderCounts.get(folder.id) ?? 0;

              return (
                <div
                  key={folder.id}
                  className={`inline-flex h-8 items-center rounded-full border text-xs transition-all ${
                    isSelected
                      ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                      : 'border-input bg-background text-foreground hover:bg-accent/60'
                  } ${
                    isDropHover ? 'ring-2 ring-primary bg-primary/15' : ''
                  }`}
                  onDragOver={(e) => {
                    if (
                      Array.from(e.dataTransfer.types ?? []).includes(
                        FOLIO_DOC_DRAG_MIME,
                      )
                    ) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      setDragOverFolderTarget(folder.id);
                    }
                  }}
                  onDragLeave={() =>
                    setDragOverFolderTarget((prev) =>
                      prev === folder.id ? null : prev,
                    )
                  }
                  onDrop={(e) => void handleDropDocOnFolder(e, folder.id)}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFolder(folder.id)}
                    className="inline-flex h-full items-center gap-1.5 pl-3 pr-1.5 font-medium focus-visible:outline-none"
                  >
                    {isSelected ? (
                      <FolderOpen className="size-3.5 shrink-0" />
                    ) : (
                      <Folder className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className="max-w-[140px] truncate">
                      {folder.name}
                    </span>
                    <span className="text-[11px] opacity-75 tabular-nums">
                      {count}
                    </span>
                  </button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Opciones de la carpeta ${folder.name}`}
                        className={`mr-1 inline-flex size-6 items-center justify-center rounded-full transition-colors ${
                          isSelected
                            ? 'hover:bg-primary-foreground/15'
                            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                        }`}
                      >
                        <MoreHorizontal className="size-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onClick={() => openRenameFolderDialog(folder)}
                      >
                        <Pencil className="mr-2 size-4" />
                        Renombrar carpeta
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => setFolderToDelete(folder)}
                      >
                        <Trash2 className="mr-2 size-4" />
                        Eliminar carpeta
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              );
            })}

            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 gap-1.5 rounded-full border border-dashed border-border px-3 text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground"
              onClick={() => openCreateFolderDialog()}
            >
              <FolderPlus className="size-3.5" />
              <span>Nueva carpeta</span>
            </Button>
          </section>
        )}

        {/* Toolbar: Search & Sort */}
        {documents && documents.length > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeFolderRecord
                    ? `Buscar en "${activeFolderRecord.name}"...`
                    : 'Buscar por título o archivo...'
                }
                className="pl-9"
              />
            </div>

            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="text-xs">
                {filteredDocuments.length} de {documents.length} documento
                {documents.length === 1 ? '' : 's'}
              </span>
              <Select
                value={sortBy}
                onValueChange={(v) => setSortBy(v as SortOption)}
              >
                <SelectTrigger className="w-44 h-9">
                  <SelectValue placeholder="Ordenar por" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Abiertos recientemente</SelectItem>
                  <SelectItem value="title">Título (A–Z)</SelectItem>
                  <SelectItem value="progress">Mayor progreso</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {/* Empty state / Loading / Grid */}
        {documents === undefined ? (
          <div className="flex flex-1 items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="mr-2 size-5 animate-spin" />
            Cargando biblioteca...
          </div>
        ) : documents.length === 0 ? (
          // Toda la zona abre el selector de archivos; los botones frenan la propagación
          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-card/50 p-12 text-center transition-colors hover:border-primary/50 hover:bg-card cursor-pointer"
          >
            <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
              <Upload className="size-7" />
            </div>
            <h2 className="text-lg font-semibold">
              Tu biblioteca de {BRAND.name} está vacía
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
              Arrastrá y soltá uno o varios archivos PDF acá, o elegilos desde tu
              equipo. Se guardan en este navegador y, si querés, también en tu
              Google Drive.
            </p>
            <div
              className="mt-6 flex flex-wrap items-center justify-center gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <Button
                className="gap-2"
                type="button"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="size-4" />
                Seleccionar archivos PDF
              </Button>
              <OpenFromDriveButton
                available={isPickerConfigured}
                busy={isPickingDrive}
                onOpen={() => void handleOpenFromDrive()}
              />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {BRAND.name} solo ve los archivos que elijas.
            </p>
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed bg-card/40 px-6 py-16 text-center text-muted-foreground">
            {searchQuery.trim() ? (
              <>
                <p className="text-sm">
                  No se encontraron PDFs que coincidan con "{searchQuery}".
                </p>
                <Button
                  variant="link"
                  size="sm"
                  className="mt-2"
                  onClick={() => setSearchQuery('')}
                >
                  Limpiar búsqueda
                </Button>
              </>
            ) : activeFolderRecord ? (
              <>
                <FolderOpen className="mb-3 size-9 opacity-45" />
                <p className="text-sm font-medium text-foreground">
                  La carpeta "{activeFolderRecord.name}" está vacía
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Podés importar PDFs directamente acá, o mover documentos
                  desde su menú (⋮) o arrastrándolos a esta carpeta.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    <Upload className="size-3.5" />
                    Importar PDF acá
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedFolder('all')}
                  >
                    Ver todos los PDFs
                  </Button>
                </div>
              </>
            ) : (
              <>
                <Folder className="mb-3 size-9 opacity-45" />
                <p className="text-sm font-medium text-foreground">
                  No hay documentos sin carpeta
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Todos tus PDFs están organizados en carpetas.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-4"
                  onClick={() => setSelectedFolder('all')}
                >
                  Ver todos los PDFs
                </Button>
              </>
            )}
          </div>
        ) : (
          <section
            aria-label="Documentos PDF"
            className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
          >
            {filteredDocuments.map((doc) => (
              <DocumentCard
                key={doc.id}
                document={doc}
                highlightCount={highlightCounts?.get(doc.id) ?? 0}
                folders={folders}
                folderName={
                  activeFolder === 'all' && doc.folderId
                    ? folderMap.get(doc.folderId)?.name
                    : undefined
                }
                onOpen={onOpenDocument}
                onRename={(d) => {
                  setDocToRename(d);
                  setRenameValue(d.title);
                }}
                onDelete={(d) => setDocToDelete(d)}
                onMoveToFolder={(d, folderId) =>
                  void handleMoveDocToFolder(d, folderId)
                }
                onCreateFolderForDoc={(d) => openCreateFolderDialog(d)}
              />
            ))}
          </section>
        )}
      </main>

      <footer className="mx-auto w-full max-w-7xl px-4 pb-6 sm:px-6">
        <LegalLinks className="justify-center sm:justify-start" />
      </footer>

      {/* Fullscreen drag overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs">
          <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-primary bg-card px-12 py-10 text-center shadow-xl">
            <Upload className="mb-3 size-10 text-primary" />
            <p className="text-lg font-semibold">
              {activeFolderRecord
                ? `Soltá tus PDFs para agregarlos a "${activeFolderRecord.name}"`
                : 'Soltá tus PDFs para importarlos'}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Se guardan en este navegador para leer sin conexión
            </p>
          </div>
        </div>
      )}

      {/* Create / Rename folder dialog */}
      <Dialog
        open={Boolean(folderDialog)}
        onOpenChange={(open) => {
          if (!open) {
            setFolderDialog(null);
            setFolderNameInput('');
          }
        }}
      >
        <DialogContent>
          <form onSubmit={handleSubmitFolderDialog}>
            <DialogHeader>
              <DialogTitle>
                {folderDialog?.type === 'rename'
                  ? 'Renombrar carpeta'
                  : 'Nueva carpeta'}
              </DialogTitle>
              <DialogDescription>
                {folderDialog?.type === 'rename'
                  ? 'Cambiá el nombre de la carpeta.'
                  : folderDialog?.assignDoc
                    ? `Creá una carpeta para guardar "${folderDialog.assignDoc.title}".`
                    : 'Creá una carpeta para agrupar tus PDFs por tema, materia o proyecto.'}
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                value={folderNameInput}
                onChange={(e) => setFolderNameInput(e.target.value)}
                placeholder="Ej: Facultad, Novelas, Trabajo..."
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFolderDialog(null);
                  setFolderNameInput('');
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={!folderNameInput.trim()}>
                {folderDialog?.type === 'rename'
                  ? 'Guardar'
                  : 'Crear carpeta'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete folder confirmation dialog */}
      <Dialog
        open={Boolean(folderToDelete)}
        onOpenChange={(open) => !open && setFolderToDelete(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar carpeta</DialogTitle>
            <DialogDescription>
              ¿Seguro que querés eliminar la carpeta{' '}
              <strong>"{folderToDelete?.name}"</strong>? Los PDFs dentro de ella
              no se borrarán; quedarán disponibles en{' '}
              <strong>Sin carpeta</strong>.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFolderToDelete(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleConfirmDeleteFolder}>
              Eliminar carpeta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete document confirmation dialog */}
      <Dialog
        open={Boolean(docToDelete)}
        onOpenChange={(open) => !open && setDocToDelete(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar documento</DialogTitle>
            <DialogDescription>
              ¿Seguro que querés eliminar{' '}
              <strong>"{docToDelete?.title}"</strong>? También se eliminarán
              su progreso de lectura y todas sus anotaciones para liberar espacio
              en tu navegador.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDocToDelete(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>
              Eliminar definitivamente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename document dialog */}
      <Dialog
        open={Boolean(docToRename)}
        onOpenChange={(open) => !open && setDocToRename(null)}
      >
        <DialogContent>
          <form onSubmit={handleConfirmRename}>
            <DialogHeader>
              <DialogTitle>Renombrar documento</DialogTitle>
              <DialogDescription>
                Cambiá el título visible en tu biblioteca.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                placeholder="Título del documento"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDocToRename(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={!renameValue.trim()}>
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
