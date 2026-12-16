import { useSyncExternalStore } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/button';
import { BRAND } from '@/lib/brand';
import { AppLink } from './AppLink';
import { LegalLinks } from './LegalLinks';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void): () => void {
  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );
}

/** Resalta una palabra del titular con el resaltador de la marca. */
function Tagline({ text, highlight }: { text: string; highlight: string }) {
  const index = text.indexOf(highlight);
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-sm bg-brand-highlight px-1 text-brand-highlight-foreground">
        {highlight}
      </mark>
      {text.slice(index + highlight.length)}
    </>
  );
}

const FEATURES = [
  {
    title: 'Lectura larga',
    text: 'Abrís tus PDF y volvés a la página donde los dejaste.',
  },
  {
    title: 'Subrayados por color',
    text: 'Subrayás en colores y etiquetás cada color para agrupar por tema.',
  },
  {
    title: 'Notas',
    text: 'Escribís notas junto a cada subrayado.',
  },
  {
    title: 'Traducción',
    text: 'Traducís un fragmento seleccionado con MyMemory, LibreTranslate o DeepL.',
  },
  {
    title: 'Lectura en voz alta',
    text: 'Escuchás el texto con las voces que tenga tu navegador.',
  },
  {
    title: 'Exportar a Markdown',
    text: 'Pasás tus subrayados y notas a un archivo Markdown para repasarlos en otra app.',
  },
];

export function LandingPage() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <BrandLogo size="sm" />
          <AppLink
            href="/biblioteca"
            className="text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Abrir biblioteca
          </AppLink>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-5xl px-5 pt-10 pb-14 sm:pt-16">
          <p className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            {BRAND.name}
          </p>
          <h1 className="mt-3 max-w-[24ch] font-serif text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
            <Tagline text={BRAND.tagline} highlight="subrayá" />
          </h1>
          <p className="mt-5 max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            {BRAND.description}
          </p>
          <div className="mt-8">
            <Button asChild size="lg">
              <AppLink href="/biblioteca">
                Empezar
                <ArrowRight />
              </AppLink>
            </Button>
          </div>

          <figure className="mt-12">
            <video
              src="/demo.webm"
              autoPlay={!reducedMotion}
              muted
              loop
              playsInline
              controls
              preload="metadata"
              aria-label={`Demostración del lector ${BRAND.name}`}
              className="w-full rounded-lg border border-border bg-muted"
            >
              Tu navegador no puede reproducir este video.
            </video>
            <figcaption className="mt-3 text-sm text-muted-foreground">
              Una vuelta rápida por el lector.
            </figcaption>
          </figure>
        </section>

        <section
          aria-labelledby="que-podes-hacer"
          className="border-t border-border"
        >
          <div className="mx-auto max-w-5xl px-5 py-14">
            <h2
              id="que-podes-hacer"
              className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              Qué podés hacer
            </h2>
            <ul className="mt-8 grid gap-x-10 sm:grid-cols-2">
              {FEATURES.map((feature) => (
                <li
                  key={feature.title}
                  className="border-t border-border py-5"
                >
                  <h3 className="font-semibold">{feature.title}</h3>
                  <p className="mt-1.5 text-muted-foreground">{feature.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          id="google-drive"
          aria-labelledby="como-usa-drive"
          className="border-t border-border"
        >
          <div className="mx-auto max-w-5xl px-5 py-14">
            <h2
              id="como-usa-drive"
              className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              Cómo usa Google Drive
            </h2>
            <ul className="mt-6 max-w-[68ch] list-disc space-y-3 pl-5 text-muted-foreground">
              <li>
                {BRAND.name} no tiene servidor propio. Tus PDF, subrayados y notas
                quedan en tu navegador.
              </li>
              <li>
                Vos elegís qué PDF abrir en el selector de Google. {BRAND.name} solo
                accede a esos archivos y a los que la app crea.
              </li>
              <li>
                Si iniciás sesión con Google y activás la sincronización, tu
                biblioteca se guarda en una carpeta tuya llamada «
                {BRAND.driveFolderName}» dentro de tu Drive.
              </li>
              <li>
                El permiso de Drive se pide recién cuando usás una función de
                Drive, no al entrar a la app.
              </li>
              <li>
                Podés desconectar la cuenta o revocar el acceso cuando quieras,
                desde la app o desde{' '}
                <a
                  href="https://myaccount.google.com/permissions"
                  className="break-all underline underline-offset-4 hover:text-foreground"
                >
                  tu cuenta de Google
                </a>
                .
              </li>
            </ul>
            <p className="mt-6 max-w-[68ch] text-sm text-muted-foreground">
              Detalles completos en la{' '}
              <AppLink
                href="/privacidad"
                className="underline underline-offset-4 hover:text-foreground"
              >
                Política de Privacidad
              </AppLink>
              .
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-5 py-8 text-sm text-muted-foreground">
          <p>
            {BRAND.name}, lector de PDF. Responsable: {BRAND.owner},{' '}
            {BRAND.country}.
          </p>
          <LegalLinks />
          <p>
            Correo de soporte:{' '}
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

export default LandingPage;
