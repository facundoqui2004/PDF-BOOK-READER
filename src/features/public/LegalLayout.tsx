import type { ReactNode } from 'react';
import { BrandLogo } from '@/components/BrandLogo';
import { BRAND } from '@/lib/brand';
import { AppLink } from './AppLink';
import { LegalLinks } from './LegalLinks';

interface LegalLayoutProps {
  title: string;
  children: ReactNode;
}

/** Marco común de las páginas legales: encabezado, columna de lectura y pie. */
export function LegalLayout({ title, children }: LegalLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-[68ch] items-center justify-between gap-4 px-5 py-4">
          <AppLink href="/" aria-label={`${BRAND.name}, ir al inicio`}>
            <BrandLogo size="sm" />
          </AppLink>
          <AppLink
            href="/biblioteca"
            className="text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Ir a la biblioteca
          </AppLink>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[68ch] flex-1 px-5 py-10">
        <h1 className="font-serif text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
          {title}
        </h1>
        {children}
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[68ch] flex-col gap-3 px-5 py-6 text-sm text-muted-foreground">
          <LegalLinks />
          <p>
            Contacto:{' '}
            <a
              href={`mailto:${BRAND.supportEmail}`}
              className="break-all underline underline-offset-4 hover:text-foreground"
            >
              {BRAND.supportEmail}
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}

export default LegalLayout;
