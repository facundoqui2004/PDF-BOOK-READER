import type { ReactNode } from 'react';
import { BRAND } from '@/lib/brand';
import { LegalLayout } from './LegalLayout';

const EFFECTIVE_DATE_ES = '16 de diciembre de 2026';
const EFFECTIVE_DATE_EN = 'December 16, 2026';
const DRIVE_FILE_SCOPE_URL = 'https://www.googleapis.com/auth/drive.file';
const GOOGLE_POLICY_URL =
  'https://developers.google.com/terms/api-services-user-data-policy';

function Section({
  title,
  id,
  children,
}: {
  title: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="mt-8 space-y-3">
      <h2 className="font-serif text-xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5">{children}</ul>;
}

function PrivacyEs() {
  return (
    <div lang="es" id="espanol" className="space-y-1">
      <p className="text-sm text-muted-foreground">
        Fecha de vigencia: {EFFECTIVE_DATE_ES}
      </p>
      <p className="mt-4">
        Esta política explica qué datos trata {BRAND.name}, para qué y dónde
        quedan. {BRAND.name} es un lector de PDF que funciona en tu navegador.
      </p>

      <Section title="1. Responsable">
        <p>
          {BRAND.name} lo opera {BRAND.owner}, {BRAND.country}. Para cualquier
          consulta sobre esta política, escribí a{' '}
          <a
            href={`mailto:${BRAND.supportEmail}`}
            className="break-all underline underline-offset-4"
          >
            {BRAND.supportEmail}
          </a>
          .
        </p>
      </Section>

      <Section title="2. Datos que usa">
        <List>
          <li>
            <strong>Datos de tu cuenta de Google</strong>, solo si iniciás
            sesión con Google: correo electrónico, nombre y foto de perfil.
          </li>
          <li>
            <strong>Archivos de Google Drive</strong>: solo los que creás con
            la app o elegís vos en el selector de Google Drive.
          </li>
          <li>
            <strong>Tu contenido</strong>: los PDF que importás, tus
            subrayados, notas, etiquetas, progreso de lectura y preferencias.
          </li>
        </List>
      </Section>

      <Section title="3. Para qué los usa">
        <p>
          Los datos de Google sirven para mostrar qué cuenta está conectada y
          para abrir y sincronizar tus PDF en tu Drive. Tu contenido sirve para
          que la app funcione. No usamos tus datos para publicidad, perfiles ni
          analítica.
        </p>
      </Section>

      <Section title="4. Permisos de Google que pide">
        <List>
          <li>
            <code>openid</code>: confirma tu identidad al iniciar sesión.
          </li>
          <li>
            <code className="break-all">https://www.googleapis.com/auth/userinfo.email</code>: lee tu
            correo electrónico para mostrar la cuenta conectada.
          </li>
          <li>
            <code className="break-all">https://www.googleapis.com/auth/userinfo.profile</code>: lee
            tu nombre y foto de perfil.
          </li>
          <li>
            <code className="break-all">{DRIVE_FILE_SCOPE_URL}</code> (drive.file): acceso solo a los
            archivos que {BRAND.name} crea o que elegís en el selector de Google. {BRAND.name}{' '}
            no ve el resto de tu Drive. Este permiso se pide recién cuando usás
            una función de Drive, como sincronizar, y no al iniciar sesión.
          </li>
        </List>
      </Section>

      <Section title="5. Dónde se guardan">
        <List>
          <li>
            <strong>En tu navegador</strong>: la biblioteca (PDF, subrayados y
            notas), las preferencias y el correo, nombre y foto de la cuenta
            conectada en IndexedDB; el token temporal de acceso
            de Google en el almacenamiento local del navegador.
          </li>
          <li>
            <strong>En tu Drive</strong>: si activás la sincronización, dentro
            de la carpeta «{BRAND.driveFolderName}» de tu cuenta.
          </li>
          <li>
            Si exportás tus apuntes a Google Docs, {BRAND.name} crea un documento
            nuevo en tu Drive, en la carpeta «{BRAND.driveFolderName}», con tus
            subrayados, notas y capturas.
          </li>
        </List>
        <p>
          {BRAND.name} no tiene servidor propio donde guardar tus datos. No
          vende, no comparte ni publica tu información, no tiene publicidad ni
          analítica, y no usa tus datos para entrenar modelos de IA.
        </p>
      </Section>

      <Section title="6. Servicios de terceros">
        <List>
          <li>
            <strong>Traducción</strong>: solo se envía el texto que elegís
            traducir, al proveedor configurado (MyMemory, LibreTranslate o
            DeepL). La clave de DeepL se guarda solo en tu navegador y se usa
            para pedir traducciones a DeepL. Si configurás un servidor de
            LibreTranslate o un proxy CORS propio o de terceros, el texto (y en
            el caso de DeepL, también la clave) pasa por ese servicio.
          </li>
          <li>
            <strong>Lectura en voz alta</strong>: usa las voces instaladas en tu
            navegador o sistema. Algunas voces en línea pueden enviar el texto
            al proveedor de esa voz.
          </li>
          <li>
            <strong>Resumen con Claude</strong>: {BRAND.name} solo copia el
            texto al portapapeles. No envía nada a Claude. Lo que pegues en otro
            servicio se rige por las políticas de ese servicio.
          </li>
          <li>
            <strong>Google</strong>: el inicio de sesión y el selector de
            archivos son de Google, y sus servicios reciben las solicitudes
            necesarias para funcionar.
          </li>
          <li>
            <strong>Hosting</strong>: la app se publica en Vercel, que puede
            registrar datos técnicos habituales, como la dirección IP.
          </li>
        </List>
      </Section>

      <Section title="7. Cómo revocar el acceso">
        <p>
          Podés quitarle el acceso a {BRAND.name} cuando quieras desde{' '}
          <a
            href="https://myaccount.google.com/permissions"
            className="break-all underline underline-offset-4"
          >
            https://myaccount.google.com/permissions
          </a>{' '}
          o desde la app, en Configuración &gt; Cuenta Google, con el botón para
          desconectar. Desconectar la cuenta no borra nada de tu Drive.
        </p>
      </Section>

      <Section title="8. Cómo borrar tus datos">
        <List>
          <li>
            <strong>Datos locales</strong>: en Configuración, con «Borrar todos
            mis datos locales», se borran la biblioteca y los ajustes guardados
            en ese navegador.
          </li>
          <li>
            <strong>Archivos en tu Drive</strong>: los borrás desde Google Drive,
            en la carpeta «{BRAND.driveFolderName}». Si borrás un documento desde
            la app con la sincronización activa, la app también intenta quitarlo
            de tu Drive.
          </li>
        </List>
      </Section>

      <Section title="9. Conservación">
        <p>
          Los datos locales se conservan hasta que los borres. Los archivos en
          tu Drive se conservan mientras existan en tu cuenta.
        </p>
      </Section>

      <Section title="10. Menores">
        <p>
          {BRAND.name} no está dirigida a menores de 13 años y no recopila
          datos de menores de 13 años de forma intencional.
        </p>
      </Section>

      <Section title="11. Cambios">
        <p>
          Si cambiamos esta política, actualizaremos la fecha de vigencia de
          esta página.
        </p>
      </Section>

      <Section title="12. Contacto">
        <p>
          <a
            href={`mailto:${BRAND.supportEmail}`}
            className="break-all underline underline-offset-4"
          >
            {BRAND.supportEmail}
          </a>
        </p>
      </Section>

      <p className="mt-8 rounded-md border border-border p-4 text-sm">
        {`El uso y la transferencia de información recibida de las API de Google por parte de ${BRAND.name} se ajusta a la Política de Datos del Usuario de los Servicios de API de Google, incluidos los requisitos de Uso Limitado.`}{' '}
        <a
          href={GOOGLE_POLICY_URL}
          className="break-all underline underline-offset-4"
        >
          {GOOGLE_POLICY_URL}
        </a>
      </p>
    </div>
  );
}

function PrivacyEn() {
  return (
    <div lang="en" id="english" className="space-y-1 border-t border-border pt-10">
      <h2 className="font-serif text-2xl font-semibold tracking-tight">
        Privacy Policy (English)
      </h2>
      <p className="text-sm text-muted-foreground">
        Effective date: {EFFECTIVE_DATE_EN}
      </p>
      <p className="mt-4">
        This policy explains which data {BRAND.name} handles, why, and where it
        is kept. {BRAND.name} is a PDF reader that runs in your browser.
      </p>

      <Section title="1. Controller">
        <p>
          {BRAND.name} is operated by {BRAND.owner}, {BRAND.country}. For any
          question about this policy, write to{' '}
          <a
            href={`mailto:${BRAND.supportEmail}`}
            className="break-all underline underline-offset-4"
          >
            {BRAND.supportEmail}
          </a>
          .
        </p>
      </Section>

      <Section title="2. Data we use">
        <List>
          <li>
            <strong>Google account data</strong>, only if you sign in with
            Google: email address, name and profile photo.
          </li>
          <li>
            <strong>Google Drive files</strong>: only the files you create with
            the app or pick in the Google Drive file picker.
          </li>
          <li>
            <strong>Your content</strong>: the PDFs you import, your
            highlights, notes, labels, reading progress and preferences.
          </li>
        </List>
      </Section>

      <Section title="3. Why we use it">
        <p>
          Google data is used to show which account is connected and to open
          and sync your PDFs in your Drive. Your content is used so the app
          works. We do not use your data for advertising, profiling or
          analytics.
        </p>
      </Section>

      <Section title="4. Google permissions we request">
        <List>
          <li>
            <code>openid</code>: confirms your identity when you sign in.
          </li>
          <li>
            <code className="break-all">https://www.googleapis.com/auth/userinfo.email</code>: reads
            your email address to show the connected account.
          </li>
          <li>
            <code className="break-all">https://www.googleapis.com/auth/userinfo.profile</code>: reads
            your name and profile photo.
          </li>
          <li>
            <code className="break-all">{DRIVE_FILE_SCOPE_URL}</code> (drive.file): access only to
            files {BRAND.name} creates or that you pick in the Google file picker. {BRAND.name}{' '}
            cannot see the rest of your Drive. This permission is requested only
            when you use a Drive feature, such as sync, not when you sign in.
          </li>
        </List>
      </Section>

      <Section title="5. Where it is stored">
        <List>
          <li>
            <strong>In your browser</strong>: your library (PDFs, highlights and
            notes), preferences and the connected account's email, name and photo
            in IndexedDB; the temporary Google access
            token in the browser's local storage.
          </li>
          <li>
            <strong>In your Drive</strong>: if you turn on sync, inside the
            folder «{BRAND.driveFolderName}» in your account.
          </li>
          <li>
            If you export your notes to Google Docs, {BRAND.name} creates a new
            document in your Drive, in the folder «{BRAND.driveFolderName}», with
            your highlights, notes and captures.
          </li>
        </List>
        <p>
          {BRAND.name} has no server of its own where your data is kept. We do
          not sell, share or publish your information, there is no advertising
          or analytics, and we do not use your data to train AI models.
        </p>
      </Section>

      <Section title="6. Third-party services">
        <List>
          <li>
            <strong>Translation</strong>: only the text you choose to translate
            is sent to the configured provider (MyMemory, LibreTranslate or
            DeepL). The DeepL key is stored only in your browser and is used only
            to request translations from DeepL. If you configure a LibreTranslate
            server or a CORS proxy of your own or a third party's, the text (and
            for DeepL, the key too) goes through that service.
          </li>
          <li>
            <strong>Read aloud</strong>: uses the voices installed in your
            browser or system. Some online voices may send the text to that
            voice's provider.
          </li>
          <li>
            <strong>Summary with Claude</strong>: {BRAND.name} only copies text
            to the clipboard. It does not send anything to Claude. What you paste
            into another service is governed by that service's policies.
          </li>
          <li>
            <strong>Google</strong>: sign-in and the file picker are provided by
            Google, and its services receive the requests needed to work.
          </li>
          <li>
            <strong>Hosting</strong>: the app is published on Vercel, which may
            keep standard technical logs, such as IP addresses.
          </li>
        </List>
      </Section>

      <Section title="7. How to revoke access">
        <p>
          You can remove {BRAND.name}'s access at any time from{' '}
          <a
            href="https://myaccount.google.com/permissions"
            className="break-all underline underline-offset-4"
          >
            https://myaccount.google.com/permissions
          </a>{' '}
          or from the app, in Settings &gt; Cuenta Google (Google account), using the disconnect
          button. Disconnecting your account does not delete anything from your
          Drive.
        </p>
      </Section>

      <Section title="8. How to delete your data">
        <List>
          <li>
            <strong>Local data</strong>: in Settings, «Borrar todos mis datos
            locales» (Delete all my local data) removes the library and saved
            settings in that browser.
          </li>
          <li>
            <strong>Files in your Drive</strong>: delete them from Google Drive,
            in the folder «{BRAND.driveFolderName}». If you delete a document in
            the app while sync is on, the app also tries to remove it from your
            Drive.
          </li>
        </List>
      </Section>

      <Section title="9. Retention">
        <p>
          Local data is kept until you delete it. Files in your Drive are kept
          while they exist in your account.
        </p>
      </Section>

      <Section title="10. Children">
        <p>
          {BRAND.name} is not directed at children under 13 and does not
          knowingly collect data from children under 13.
        </p>
      </Section>

      <Section title="11. Changes">
        <p>
          If we change this policy, we will update the effective date on this
          page.
        </p>
      </Section>

      <Section title="12. Contact">
        <p>
          <a
            href={`mailto:${BRAND.supportEmail}`}
            className="break-all underline underline-offset-4"
          >
            {BRAND.supportEmail}
          </a>
        </p>
      </Section>

      <p className="mt-8 rounded-md border border-border p-4 text-sm">
        {`${BRAND.name}'s use and transfer of information received from Google APIs to any other app will adhere to the Google API Services User Data Policy, including the Limited Use requirements.`}{' '}
        <a
          href={GOOGLE_POLICY_URL}
          className="break-all underline underline-offset-4"
        >
          {GOOGLE_POLICY_URL}
        </a>
      </p>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <LegalLayout title="Política de Privacidad">
      <nav aria-label="Idioma" className="mt-3 text-sm">
        <a href="#english" className="underline underline-offset-4">
          Read in English
        </a>
      </nav>
      <PrivacyEs />
      <PrivacyEn />
    </LegalLayout>
  );
}

export default PrivacyPage;
