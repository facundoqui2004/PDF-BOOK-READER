import { cn } from '@/lib/utils';
import { AppLink } from './AppLink';

interface LegalLinksProps {
  className?: string;
}

/** Links a Política de Privacidad y Términos. Pensado para biblioteca y Configuración. */
export function LegalLinks({ className }: LegalLinksProps) {
  return (
    <nav
      aria-label="Legal"
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground',
        className,
      )}
    >
      <AppLink
        href="/privacidad"
        className="underline underline-offset-4 hover:text-foreground"
      >
        Política de Privacidad
      </AppLink>
      <AppLink
        href="/terminos"
        className="underline underline-offset-4 hover:text-foreground"
      >
        Términos
      </AppLink>
    </nav>
  );
}

export default LegalLinks;
