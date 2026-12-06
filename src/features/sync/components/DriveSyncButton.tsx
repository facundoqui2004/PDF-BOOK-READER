import { Cloud, CloudAlert, CloudCheck, CloudOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { formatLastOpened } from '@/lib/format';
import { useGoogleDriveSync } from '../GoogleDriveSyncProvider';

interface DriveSyncButtonProps {
  compact?: boolean;
  onOpenSyncSettings?: () => void;
}

export function DriveSyncButton({
  compact = false,
  onOpenSyncSettings,
}: DriveSyncButtonProps) {
  const {
    isConfigured,
    hasActiveToken,
    status,
    progressMessage,
    lastError,
    cloudSync,
    syncNow,
  } = useGoogleDriveSync();

  const handleClick = () => {
    if (!isConfigured) {
      onOpenSyncSettings?.();
      return;
    }
    void syncNow({ interactive: true, silent: false });
  };

  let Icon = CloudOff;
  let iconClass = 'text-muted-foreground';
  let label = 'Google Drive';
  let tooltipText = 'Configurar contenedor en Google Drive';

  if (status === 'syncing') {
    Icon = RefreshCw;
    iconClass = 'animate-spin text-primary';
    label = 'Sincronizando...';
    tooltipText = progressMessage || 'Sincronizando con Google Drive...';
  } else if (status === 'error') {
    Icon = CloudAlert;
    iconClass = 'text-destructive';
    label = 'Reintentar Drive';
    tooltipText = lastError || 'Error de sincronización. Clic para reintentar.';
  } else if (isConfigured && hasActiveToken) {
    Icon = CloudCheck;
    iconClass = 'text-emerald-600 dark:text-emerald-400';
    label = 'Sincronizado';
    tooltipText = cloudSync.lastSyncedAt
      ? `Sincronizado ${formatLastOpened(cloudSync.lastSyncedAt).toLowerCase()}${cloudSync.connectedEmail ? ` (${cloudSync.connectedEmail})` : ''}. Clic para sincronizar ahora.`
      : 'Conectado a Google Drive. Clic para sincronizar ahora.';
  } else if (isConfigured) {
    Icon = Cloud;
    iconClass = 'text-foreground';
    label = 'Conectar Drive';
    tooltipText = cloudSync.connectedEmail
      ? `Reconectar con ${cloudSync.connectedEmail} y sincronizar`
      : 'Conectar tu cuenta de Google Drive para respaldar PDFs y notas';
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {compact ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            disabled={status === 'syncing'}
            onClick={handleClick}
            aria-label={tooltipText}
          >
            <Icon className={`size-4 ${iconClass}`} />
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={status === 'syncing'}
            onClick={handleClick}
          >
            <Icon className={`size-3.5 ${iconClass}`} />
            <span className="hidden md:inline">{label}</span>
          </Button>
        )}
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{tooltipText}</TooltipContent>
    </Tooltip>
  );
}
