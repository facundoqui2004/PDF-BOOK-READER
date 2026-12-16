import type { ReactNode } from 'react';
import { BRAND } from '@/lib/brand';
import { LegalLayout } from './LegalLayout';

const EFFECTIVE_DATE_ES = '16 de diciembre de 2026';
const REPO_URL = 'https://github.com/facundoqui2004/PDF-BOOK-READER';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 space-y-3">
      <h2 className="font-serif text-xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function TermsPage() {
  return (
    <LegalLayout title="Términos de uso">
      <div lang="es" className="space-y-1">
        <p className="mt-3 text-sm text-muted-foreground">
          Fecha de vigencia: {EFFECTIVE_DATE_ES}
        </p>
        <p className="mt-4">
          Al usar {BRAND.name} aceptás estos términos. Si no estás de acuerdo,
          no uses la app.
        </p>

        <Section title="1. Uso gratuito">
          <p>
            {BRAND.name} es gratuita. Podés usarla sin crear una cuenta propia:
            la biblioteca funciona en tu navegador. Iniciar sesión con Google es
            opcional y sirve solo para sincronizar con tu Google Drive.
          </p>
        </Section>

        <Section title="2. Sin garantías">
          <p>
            La app se ofrece «tal cual», sin garantías de ningún tipo, expresas
            o implícitas, incluidas las de funcionamiento continuo, ausencia de
            errores o aptitud para un fin particular. No garantizamos que la
            traducción, la lectura en voz alta ni la sincronización funcionen en
            todos los navegadores o dispositivos.
          </p>
        </Section>

        <Section title="3. Código abierto">
          <p>
            El código de {BRAND.name} tiene licencia MIT. Podés verlo, usarlo,
            modificarlo y redistribuirlo según esa licencia, en{' '}
            <a
              href={REPO_URL}
              className="break-all underline underline-offset-4"
            >
              {REPO_URL}
            </a>
            .
          </p>
        </Section>

        <Section title="4. Tus archivos y tus copias">
          <p>
            Vos sos responsable de los PDF que importás y de su contenido, y de
            tener los derechos necesarios para usarlos. Los datos se guardan en
            tu navegador y, si activás la sincronización, en tu Google Drive.
            Hacé copias de seguridad de lo que te importe, por ejemplo
            exportando tus subrayados o guardando tus archivos originales. No
            nos hacemos responsables por pérdidas de datos causadas por borrar
            el historial o el almacenamiento del navegador, por cambios en tu
            cuenta de Google o por fallas del dispositivo.
          </p>
        </Section>

        <Section title="5. Servicios de terceros">
          <p>
            {BRAND.name} usa servicios de terceros, como Google (inicio de sesión
            y Drive), proveedores de traducción y las voces de tu navegador o
            sistema. Cada uno se rige por sus propios términos y políticas. No
            controlamos esos servicios ni respondemos por su disponibilidad o
            por lo que hagan con los datos que reciben.
          </p>
        </Section>

        <Section title="6. Cambios">
          <p>
            Podemos modificar estos términos. Si lo hacemos, actualizaremos la
            fecha de vigencia de esta página. Seguir usando la app después de
            un cambio implica aceptarlo.
          </p>
        </Section>

        <Section title="7. Ley aplicable">
          <p>
            Estos términos se rigen por las leyes de la República Argentina. Para
            cualquier conflicto, las partes se someten a los tribunales
            ordinarios que correspondan según la ley argentina.
          </p>
        </Section>

        <Section title="8. Contacto">
          <p>
            {BRAND.owner}, {BRAND.country}.{' '}
            <a
              href={`mailto:${BRAND.supportEmail}`}
              className="break-all underline underline-offset-4"
            >
              {BRAND.supportEmail}
            </a>
          </p>
        </Section>
      </div>
    </LegalLayout>
  );
}

export default TermsPage;
