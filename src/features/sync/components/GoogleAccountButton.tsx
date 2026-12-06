import {
  Check,
  CloudCheck,
  ExternalLink,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { formatLastOpened } from '@/lib/format';
import { useGoogleDriveSync } from '../GoogleDriveSyncProvider';

export function GoogleLogo({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.29a12 12 0 0 0 0 10.8l3.99-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6l3.99 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

interface GoogleAccountButtonProps {
  compact?: boolean;
}

export function GoogleAccountButton({
  compact = false,
}: GoogleAccountButtonProps) {
  const {
    isSignedIn,
    status,
    progressMessage,
    cloudSync,
    signInWithGoogle,
    syncNow,
    setAutoSync,
    signOut,
  } = useGoogleDriveSync();

  const driveFolderUrl = cloudSync.rootFolderId
    ? `https://drive.google.com/drive/folders/${cloudSync.rootFolderId}`
    : null;

  const displayName =
    cloudSync.connectedName || cloudSync.connectedEmail || 'Cuenta Google';
  const initial = displayName.charAt(0).toUpperCase();
  const hasRememberedAccount = Boolean(cloudSync.connectedEmail);

  if (!isSignedIn) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size={compact ? 'icon' : 'sm'}
            disabled={status === 'syncing'}
            onClick={() => void signInWithGoogle()}
            className={
              hasRememberedAccount
                ? compact
                  ? 'relative size-8 rounded-full p-0'
                  : 'relative h-8 gap-2 rounded-full pl-1 pr-2.5 text-xs font-medium'
                : compact
                  ? 'size-8'
                  : 'h-8 gap-2 px-3 text-xs font-medium'
            }
            aria-label={
              hasRememberedAccount
                ? `Reconectar cuenta Google: ${displayName}`
                : 'Iniciar sesión con Google'
            }
          >
            {status === 'syncing' ? (
              <RefreshCw className="size-3.5 animate-spin text-primary" />
            ) : hasRememberedAccount ? (
              cloudSync.connectedPicture ? (
                <img
                  src={cloudSync.connectedPicture}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="size-6 rounded-full object-cover opacity-80"
                />
              ) : (
                <span className="flex size-6 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground">
                  {initial}
                </span>
              )
            ) : (
              <GoogleLogo className="size-4 shrink-0" />
            )}
            {!compact && (
              <span className="hidden sm:inline">
                {status === 'syncing'
                  ? 'Conectando...'
                  : hasRememberedAccount
                    ? 'Reconectar'
                    : 'Iniciar sesión con Google'}
              </span>
            )}
            {hasRememberedAccount && (
              <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-amber-400 ring-2 ring-background" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {progressMessage ||
            (hasRememberedAccount
              ? `Sesión pausada (${cloudSync.connectedEmail}). Clic para reconectar y sincronizar`
              : 'Inicia sesión con Google para guardar tus PDFs y notas en tu Drive')}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size={compact ? 'icon' : 'sm'}
              className={
                compact
                  ? 'relative size-8 rounded-full p-0'
                  : 'relative h-8 gap-2 rounded-full pl-1 pr-2.5 text-xs'
              }
              aria-label={`Cuenta Google: ${displayName}`}
            >
              {cloudSync.connectedPicture ? (
                <img
                  src={cloudSync.connectedPicture}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="size-6 rounded-full object-cover"
                />
              ) : (
                <span className="flex size-6 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                  {initial}
                </span>
              )}

              {!compact && (
                <span className="hidden max-w-[120px] truncate md:inline">
                  {status === 'syncing' ? 'Sincronizando...' : displayName}
                </span>
              )}

              {/* Live sync status dot */}
              <span
                className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background ${
                  status === 'syncing'
                    ? 'animate-pulse bg-amber-400'
                    : status === 'error'
                      ? 'bg-destructive'
                      : 'bg-emerald-500'
                }`}
              />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>
          {progressMessage ||
            (cloudSync.lastSyncedAt
              ? `Sincronizado ${formatLastOpened(cloudSync.lastSyncedAt).toLowerCase()}`
              : 'Conectado con Google Drive')}
        </TooltipContent>
      </Tooltip>

      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-0.5">
            <p className="truncate text-sm font-medium leading-none">
              {displayName}
            </p>
            {cloudSync.connectedEmail && (
              <p className="truncate text-xs text-muted-foreground">
                {cloudSync.connectedEmail}
              </p>
            )}
            <p className="flex items-center gap-1 pt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
              <CloudCheck className="size-3 shrink-0" />
              {status === 'syncing'
                ? progressMessage || 'Sincronizando...'
                : cloudSync.lastSyncedAt
                  ? `Sincronizado ${formatLastOpened(cloudSync.lastSyncedAt).toLowerCase()}`
                  : 'Conectado a Google Drive'}
            </p>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          disabled={status === 'syncing'}
          onClick={() => void syncNow({ interactive: true, silent: false })}
        >
          <RefreshCw
            className={`mr-2 size-4 ${status === 'syncing' ? 'animate-spin' : ''}`}
          />
          Sincronizar ahora
        </DropdownMenuItem>

        {driveFolderUrl && (
          <DropdownMenuItem asChild>
            <a href={driveFolderUrl} target="_blank" rel="noreferrer">
              <ExternalLink className="mr-2 size-4" />
              Ver carpeta en Google Drive
            </a>
          </DropdownMenuItem>
        )}

        <DropdownMenuItem
          onClick={() => void setAutoSync(!cloudSync.autoSync)}
        >
          <Check
            className={`mr-2 size-4 ${
              cloudSync.autoSync ? 'opacity-100' : 'opacity-0'
            }`}
          />
          Auto-sincronizar
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => void signOut()}
        >
          <LogOut className="mr-2 size-4" />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
