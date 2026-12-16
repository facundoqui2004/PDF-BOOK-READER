import { useState } from 'react';
import { ExternalLink, Trash2, Unplug } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useGoogleDriveSync } from '@/features/sync/GoogleDriveSyncProvider';

type ConfirmAction = 'disconnect' | 'clearAll' | null;

export function DataPrivacySection() {
  const {
    isConfigured,
    status,
    disconnectAndClearDriveData,
    clearAllData,
  } = useGoogleDriveSync();
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [isBusy, setIsBusy] = useState(false);
  const isSyncing = status === 'syncing';

  const closeConfirm = () => {
    if (!isBusy) setConfirmAction(null);
  };

  const handleDisconnect = async () => {
    setIsBusy(true);
    try {
      await disconnectAndClearDriveData();
    } catch {
      toast.error('No se pudo desconectar Google Drive. Probá de nuevo.');
    } finally {
      setIsBusy(false);
      setConfirmAction(null);
    }
  };

  const handleClearAll = async () => {
    setIsBusy(true);
    try {
      // Recarga la app al terminar: el estado busy se mantiene hasta entonces
      await clearAllData();
    } catch {
      setIsBusy(false);
      setConfirmAction(null);
      toast.error('No se pudieron borrar los datos de este navegador. Probá de nuevo.');
    }
  };

  return (
    <section
      aria-labelledby="data-privacy-title"
      className="space-y-4 rounded-xl border p-4"
    >
      <div>
        <h3 id="data-privacy-title" className="text-sm font-semibold">
          Tus datos
        </h3>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          Podés quitar de este dispositivo lo que vino de Drive o borrar todo lo
          local. Lo que está guardado en tu Drive no se toca.
        </p>
      </div>

      {isConfigured && (
        <div className="space-y-2 border-t pt-4">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Revoca el permiso de Folio en Google y borra de este dispositivo los
            PDF que vinieron de Drive.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-auto min-h-8 w-full justify-center whitespace-normal py-1.5 text-left sm:w-auto"
            disabled={isSyncing}
            onClick={() => setConfirmAction('disconnect')}
          >
            <Unplug className="size-3.5" />
            Desconectar y borrar datos de Drive de este dispositivo
          </Button>
          <a
            href="https://myaccount.google.com/permissions"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-4 hover:no-underline"
          >
            Administrar permisos en Google
            <ExternalLink className="size-3" />
          </a>
        </div>
      )}

      <div className="space-y-2 border-t pt-4">
        <p className="text-xs leading-relaxed text-muted-foreground">
          Borra la biblioteca, los subrayados, las notas y la configuración de
          este navegador. No se puede deshacer.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full gap-1.5 border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
          disabled={isSyncing}
          onClick={() => setConfirmAction('clearAll')}
        >
          <Trash2 className="size-3.5" />
          Borrar todos mis datos locales
        </Button>
      </div>

      <Dialog
        open={confirmAction === 'disconnect'}
        onOpenChange={(open) => !open && closeConfirm()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Desconectar Google Drive?</DialogTitle>
            <DialogDescription>
              Folio revoca su permiso en Google y borra de este dispositivo los
              PDF que vinieron de Drive, con sus subrayados y notas. Tu Drive no
              se toca: esos archivos siguen ahí. Los PDF que importaste desde tu
              equipo quedan. Si tenés cambios sin sincronizar en los PDF de
              Drive, se pierden.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => setConfirmAction(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isBusy}
              onClick={() => void handleDisconnect()}
            >
              {isBusy ? 'Desconectando...' : 'Desconectar y borrar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmAction === 'clearAll'}
        onOpenChange={(open) => !open && closeConfirm()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Borrar todos tus datos de este navegador?</DialogTitle>
            <DialogDescription>
              Se borra toda la biblioteca, los subrayados, las notas y la
              configuración de este navegador. Esto no se puede deshacer. Lo que
              ya está sincronizado en Google Drive queda en Drive, y se cierra la
              sesión de Google.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => setConfirmAction(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isBusy}
              onClick={() => void handleClearAll()}
            >
              {isBusy ? 'Borrando...' : 'Sí, borrar todo'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
