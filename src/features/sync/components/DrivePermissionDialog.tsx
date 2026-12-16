import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { BRAND } from '@/lib/brand';

export type DrivePermissionDecision = 'continue' | 'later';

interface DrivePermissionDialogProps {
  open: boolean;
  /** Se llama una sola vez: 'continue' al tocar Continuar, 'later' en cualquier otro cierre. */
  onDecide: (decision: DrivePermissionDecision) => void;
}

export function DrivePermissionDialog({
  open,
  onDecide,
}: DrivePermissionDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onDecide('later');
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Permiso para Google Drive</DialogTitle>
          <DialogDescription>
            {`${BRAND.name} va a pedir permiso para abrir los PDF que elijas y guardar tu biblioteca en una carpeta propia. No puede ver el resto de tu Drive.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onDecide('later')}
          >
            Ahora no
          </Button>
          <Button type="button" onClick={() => onDecide('continue')}>
            Continuar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
