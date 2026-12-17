import { toast } from 'sonner';

/** Copies plain text; shows an error toast and returns false if it fails. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    toast.error('No se pudo copiar el texto.');
    return false;
  }
}
