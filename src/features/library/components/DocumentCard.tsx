import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { DocumentRecord, FolderRecord } from '@/db/types';
import { formatFileSize, formatLastOpened } from '@/lib/format';

export const FOLIO_DOC_DRAG_MIME = 'application/x-folio-doc-id';

interface DocumentCardProps {
  document: DocumentRecord;
  highlightCount?: number;
  folders?: FolderRecord[];
  folderName?: string;
  onOpen: (id: string) => void;
  onRename: (doc: DocumentRecord) => void;
  onDelete: (doc: DocumentRecord) => void;
  onMoveToFolder?: (doc: DocumentRecord, folderId: string | undefined) => void;
  onCreateFolderForDoc?: (doc: DocumentRecord) => void;
}

export function DocumentCard({
  document: doc,
  highlightCount = 0,
  folders = [],
  folderName,
  onOpen,
  onRename,
  onDelete,
  onMoveToFolder,
  onCreateFolderForDoc,
}: DocumentCardProps) {
  const [coverUrl, setCoverUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!doc.coverBlob) {
      setCoverUrl(null);
      return;
    }
    const url = URL.createObjectURL(doc.coverBlob);
    setCoverUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [doc.coverBlob]);

  const percentage = Math.min(100, Math.max(0, Math.round(doc.progress.percentage)));

  return (
    <article
      draggable={Boolean(onMoveToFolder)}
      onDragStart={(e) => {
        if (!onMoveToFolder) return;
        e.dataTransfer.setData(FOLIO_DOC_DRAG_MIME, doc.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onClick={() => onOpen(doc.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(doc.id);
        }
      }}
      className="group relative flex flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-ring/50 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none cursor-pointer"
    >
      {/* Thumbnail container */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-muted/60 border-b">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={`Portada de ${doc.title}`}
            loading="lazy"
            draggable={false}
            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
            <FileText className="size-10 opacity-40" />
            <span className="text-xs">Sin vista previa</span>
          </div>
        )}

        {/* Top badges & actions */}
        <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2">
          <Badge
            variant="secondary"
            className="bg-background/90 text-foreground backdrop-blur-xs shadow-xs text-[11px] font-medium"
          >
            {percentage}%
          </Badge>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                size="icon"
                className="size-7 bg-background/90 backdrop-blur-xs shadow-xs opacity-90 hover:opacity-100"
                onClick={(e) => e.stopPropagation()}
                aria-label={`Opciones para ${doc.title}`}
              >
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              onClick={(e) => e.stopPropagation()}
            >
              <DropdownMenuItem onClick={() => onRename(doc)}>
                <Pencil className="mr-2 size-4" />
                Renombrar
              </DropdownMenuItem>

              {onMoveToFolder && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <FolderInput className="mr-2 size-4" />
                    Mover a carpeta
                  </DropdownMenuSubTrigger>
                  <DropdownMenuPortal>
                    <DropdownMenuSubContent className="w-48">
                      <DropdownMenuItem
                        onClick={() => onMoveToFolder(doc, undefined)}
                      >
                        <Check
                          className={`mr-2 size-4 ${
                            !doc.folderId ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                        <span className="truncate">Sin carpeta</span>
                      </DropdownMenuItem>

                      {folders.length > 0 && <DropdownMenuSeparator />}

                      {folders.map((folder) => (
                        <DropdownMenuItem
                          key={folder.id}
                          onClick={() => onMoveToFolder(doc, folder.id)}
                        >
                          <Check
                            className={`mr-2 size-4 shrink-0 ${
                              doc.folderId === folder.id
                                ? 'opacity-100'
                                : 'opacity-0'
                            }`}
                          />
                          <Folder className="mr-1.5 size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">{folder.name}</span>
                        </DropdownMenuItem>
                      ))}

                      {onCreateFolderForDoc && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => onCreateFolderForDoc(doc)}
                          >
                            <FolderPlus className="mr-2 size-4 text-primary" />
                            Nueva carpeta...
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuSubContent>
                  </DropdownMenuPortal>
                </DropdownMenuSub>
              )}

              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => onDelete(doc)}
              >
                <Trash2 className="mr-2 size-4" />
                Eliminar PDF
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Reading progress bar along bottom edge of cover */}
        <div
          className="absolute inset-x-0 bottom-0 h-1.5 bg-black/15 dark:bg-white/15"
          aria-label={`Progreso de lectura: ${percentage}%`}
        >
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>

      {/* Metadata footer */}
      <div className="flex flex-1 flex-col justify-between gap-2 p-3.5">
        <div className="space-y-1">
          <h3
            className="line-clamp-2 text-sm font-semibold leading-snug tracking-tight"
            title={doc.title}
          >
            {doc.title}
          </h3>
          <p className="text-xs text-muted-foreground">
            Pág. {doc.progress.currentPage} de {doc.pageCount} ·{' '}
            {formatFileSize(doc.fileSize)}
          </p>
          {folderName && (
            <div className="pt-0.5">
              <span className="inline-flex max-w-full items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                <Folder className="size-3 shrink-0" />
                <span className="truncate">{folderName}</span>
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1 truncate">
            <Clock className="size-3 shrink-0" />
            {formatLastOpened(doc.lastOpenedAt)}
          </span>
          {highlightCount > 0 && (
            <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 font-medium text-secondary-foreground">
              {highlightCount} nota{highlightCount === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
