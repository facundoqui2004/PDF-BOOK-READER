import { useCallback, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  Loader2,
  Moon,
  ScrollText,
  Search,
  Settings,
  Sun,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '@/app/ThemeProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import type { DocumentRecord } from '@/db/types';
import type { SettingsTabId } from '@/features/settings/SettingsDialog';
import { DriveSyncButton } from '@/features/sync/components/DriveSyncButton';
import { DocumentCard } from './components/DocumentCard';
import { StorageIndicator } from './components/StorageIndicator';
import { useDocumentImport } from './hooks/useDocumentImport';

type SortOption = 'recent' | 'title' | 'progress';

interface LibraryViewProps {
  onOpenDocument: (documentId: string) => void;
  onOpenSettings?: (tab?: SettingsTabId) => void;
}

export function LibraryView({
  onOpenDocument,
  onOpenSettings,
}: LibraryViewProps) {
  const { theme, cycleTheme } = useTheme();
  const { importFiles, status: importStatus } = useDocumentImport();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);

  const [docToDelete, setDocToDelete] = useState<DocumentRecord | null>(null);
  const [docToRename, setDocToRename] = useState<DocumentRecord | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const documents = useLiveQuery(
    () => db.documents.orderBy('lastOpenedAt').reverse().toArray(),
    [],
    undefined,
  );

  const highlightCounts = useLiveQuery(async () => {
    const all = await db.highlights.toArray();
    const map = new Map<string, number>();
    for (const h of all) {
      map.set(h.documentId, (map.get(h.documentId) ?? 0) + 1);
    }
    return map;
  }, []);

  const filteredDocuments = useMemo(() => {
    if (!documents) return [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? documents.filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            d.fileName.toLowerCase().includes(q),
        )
      : [...documents];

    if (sortBy === 'title') {
      filtered.sort((a, b) => a.title.localeCompare(b.title, 'es'));
    } else if (sortBy === 'progress') {
      filtered.sort((a, b) => b.progress.percentage - a.progress.percentage);
    } else {
      filtered.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    }
    return filtered;
  }, [documents, searchQuery, sortBy]);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current = 0;
      setIsDragging(false);
      if (e.dataTransfer.files?.length) {
        await importFiles(e.dataTransfer.files);
      }
    },
    [importFiles],
  );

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
            await importFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <BookOpen className="size-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-none tracking-tight">
                Folio
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Biblioteca PDF local
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <StorageIndicator refreshTrigger={documents?.length ?? 0} />

            <DriveSyncButton
              onOpenSyncSettings={
                onOpenSettings ? () => onOpenSettings('sync') : undefined
              }
            />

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

            <Button
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={importStatus.isImporting}
              className="gap-1.5"
            >
              {importStatus.isImporting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              <span>Importar PDF</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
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

        {/* Toolbar: Search & Sort */}
        {documents && documents.length > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por título o archivo..."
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
          <div
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-card/50 p-12 text-center transition-colors hover:border-primary/50 hover:bg-card cursor-pointer"
          >
            <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
              <Upload className="size-7" />
            </div>
            <h2 className="text-lg font-semibold">
              Tu biblioteca está vacía
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
              Arrastra y suelta uno o varios archivos PDF aquí, o haz clic para
              seleccionarlos desde tu equipo. Todo se guarda 100% en tu navegador.
            </p>
            <Button className="mt-6 gap-2" type="button">
              <Upload className="size-4" />
              Seleccionar archivos PDF
            </Button>
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-16 text-center text-muted-foreground">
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
                onOpen={onOpenDocument}
                onRename={(d) => {
                  setDocToRename(d);
                  setRenameValue(d.title);
                }}
                onDelete={(d) => setDocToDelete(d)}
              />
            ))}
          </section>
        )}
      </main>

      {/* Fullscreen drag overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs">
          <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-primary bg-card px-12 py-10 text-center shadow-xl">
            <Upload className="mb-3 size-10 text-primary" />
            <p className="text-lg font-semibold">Suelta tus PDFs para importarlos</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Se guardarán localmente en IndexedDB para lectura offline
            </p>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      <Dialog
        open={Boolean(docToDelete)}
        onOpenChange={(open) => !open && setDocToDelete(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar documento</DialogTitle>
            <DialogDescription>
              ¿Seguro que deseas eliminar{' '}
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

      {/* Rename dialog */}
      <Dialog
        open={Boolean(docToRename)}
        onOpenChange={(open) => !open && setDocToRename(null)}
      >
        <DialogContent>
          <form onSubmit={handleConfirmRename}>
            <DialogHeader>
              <DialogTitle>Renombrar documento</DialogTitle>
              <DialogDescription>
                Cambia el título visible en tu biblioteca.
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
