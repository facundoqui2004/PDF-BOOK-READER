import {
  forwardRef,
  type ButtonHTMLAttributes,
} from 'react';
import {
  Check,
  Cloud,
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
import { cn } from '@/lib/utils';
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

interface GoogleSignInButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  /** Texto del botón (también es el nombre accesible). */
  label?: string;
  /** Solo logo, cuadrado. El nombre queda en aria-label. */
  compact?: boolean;
  /** En celular muestra solo el logo; el texto aparece desde sm. */
  hideLabelOnMobile?: boolean;
  /** Muestra spinner en lugar del logo y bloquea el clic. */
  busy?: boolean;
  /**
   * Bloquea el clic sin usar el atributo disabled, así el tooltip
   * que explica el motivo sigue funcionando al pasar el mouse o enfocar.
   */
  unavailable?: boolean;
}

/**
 * Botón "Iniciar sesión con Google" siguiendo las pautas de Google:
 * logo oficial a color, fondo blanco (claro) o #131314 (oscuro), borde y texto
 * según el tema, font-medium 14px, padding 12px y 10px entre logo y texto.
 */
export const GoogleSignInButton = forwardRef<
  HTMLButtonElement,
  GoogleSignInButtonProps
>(function GoogleSignInButton(
  {
    label = 'Iniciar sesión con Google',
    compact = false,
    hideLabelOnMobile = false,
    busy = false,
    unavailable = false,
    className,
    onClick,
    ...props
  },
  ref,
) {
  const blocked = unavailable || busy;
  const hasVisibleText = !compact;

  return (
    <button
      ref={ref}
      type="button"
      aria-label={compact || hideLabelOnMobile ? label : undefined}
      aria-disabled={blocked || undefined}
      onClick={(event) => {
        if (blocked) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-md border text-[14px] leading-none font-medium whitespace-nowrap shadow-xs transition-colors outline-none',
        'focus-visible:ring-[3px] focus-visible:ring-ring/60',
        'border-[#747775] bg-[#FFFFFF] text-[#1F1F1F] hover:bg-[#F8F9FA]',
        'dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:bg-[#282A2C]',
        compact ? 'size-9' : 'min-h-10 gap-2.5 px-3 py-2.5',
        blocked && 'cursor-not-allowed opacity-60',
        className,
      )}
      {...props}
    >
      {busy ? (
        <RefreshCw className="size-5 shrink-0 animate-spin text-primary" />
      ) : (
        <GoogleLogo className="size-5 shrink-0" />
      )}
      {hasVisibleText && (
        <span className={cn(hideLabelOnMobile && 'hidden sm:inline')}>
          {label}
        </span>
      )}
    </button>
  );
});

interface GoogleAccountButtonProps {
  compact?: boolean;
}

export function GoogleAccountButton({
  compact = false,
}: GoogleAccountButtonProps) {
  const {
    isConfigured,
    isSignedIn,
    hasDriveAccess,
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
  const isSyncing = status === 'syncing';
  // Sesión iniciada pero Drive nunca se habilitó (solo identidad)
  const driveNeverEnabled =
    !hasDriveAccess && !cloudSync.driveEnabled && !cloudSync.lastSyncedAt;
  const driveStatusText = driveNeverEnabled
    ? 'Sesión iniciada. Drive sin conectar'
    : 'Conectado a Google Drive';

  if (!isConfigured) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <GoogleSignInButton
            compact={compact}
            hideLabelOnMobile={!compact}
            unavailable
          />
        </TooltipTrigger>
        <TooltipContent>
          El inicio de sesión con Google no está configurado. Folio funciona
          igual, con todo guardado en este navegador.
        </TooltipContent>
      </Tooltip>
    );
  }

  if (!isSignedIn) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <GoogleSignInButton
            compact={compact}
            hideLabelOnMobile={!compact}
            busy={isSyncing}
            label={
              hasRememberedAccount
                ? 'Reconectar con Google'
                : 'Iniciar sesión con Google'
            }
            onClick={() => void signInWithGoogle()}
          />
        </TooltipTrigger>
        <TooltipContent>
          {progressMessage ||
            (hasRememberedAccount
              ? `Sesión pausada (${cloudSync.connectedEmail}). Clic para reconectar.`
              : 'Pedimos solo tu nombre, correo y foto. Drive se pide después, si lo activás.')}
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
                  {isSyncing ? 'Sincronizando...' : displayName}
                </span>
              )}

              {/* Live sync status dot */}
              <span
                className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background ${
                  isSyncing
                    ? 'animate-pulse bg-amber-400'
                    : status === 'error'
                      ? 'bg-destructive'
                      : driveNeverEnabled
                        ? 'bg-muted-foreground'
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
              : driveStatusText)}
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
            <p
              className={cn(
                'flex items-center gap-1 pt-1 text-[11px]',
                driveNeverEnabled
                  ? 'text-muted-foreground'
                  : 'text-emerald-700 dark:text-emerald-400',
              )}
            >
              {!driveNeverEnabled && (
                <CloudCheck className="size-3 shrink-0" />
              )}
              {isSyncing
                ? progressMessage || 'Sincronizando...'
                : cloudSync.lastSyncedAt
                  ? `Sincronizado ${formatLastOpened(cloudSync.lastSyncedAt).toLowerCase()}`
                  : driveStatusText}
            </p>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        {driveNeverEnabled ? (
          <DropdownMenuItem
            disabled={isSyncing}
            onClick={() => void syncNow({ interactive: true, silent: false })}
          >
            <Cloud className="mr-2 size-4" />
            Activar sincronización con Drive
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            disabled={isSyncing}
            onClick={() => void syncNow({ interactive: true, silent: false })}
          >
            <RefreshCw
              className={`mr-2 size-4 ${isSyncing ? 'animate-spin' : ''}`}
            />
            Sincronizar ahora
          </DropdownMenuItem>
        )}

        {driveFolderUrl && (
          <DropdownMenuItem asChild>
            <a href={driveFolderUrl} target="_blank" rel="noreferrer">
              <ExternalLink className="mr-2 size-4" />
              Ver carpeta en Google Drive
            </a>
          </DropdownMenuItem>
        )}

        {!driveNeverEnabled && (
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
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem
          disabled={isSyncing}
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
