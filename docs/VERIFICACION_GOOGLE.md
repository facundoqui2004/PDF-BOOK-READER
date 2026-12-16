# Verificación de Google para Folio

> **Bloqueado hasta tener dominio propio.** Google pide que el dominio de la página principal, la Política de Privacidad y los Términos esté verificado en Search Console. `*.vercel.app` no se puede verificar. Lo bloqueado es la **verificación de marca**. Mientras tanto podés crear las credenciales y pasar la app a **En producción** para que entre cualquier cuenta: hasta que Google apruebe la marca, la pantalla de consentimiento no muestra el nombre y el logo verificados.

Datos fijos:
- Nombre: **Folio** (idéntico en Google Cloud, la app, el manifest y el logo).
- Responsable: Facundo Quiñonez, Argentina.
- Correo de soporte: el de `supportEmail` en `src/lib/brand.ts`.
- Permisos: `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`, `.../auth/drive.file`. Ningún otro.

## 1. Branding (Google Auth Platform > Branding)

- [ ] Nombre de la app: `Folio` (exacto, sin variantes).
- [ ] Logo: `public/logo-120.png` (120×120 px).
- [ ] Correo de asistencia para usuarios: el correo de soporte.
- [ ] Página principal: `https://TU-DOMINIO/` (pública, sin login).
- [ ] Política de privacidad: `https://TU-DOMINIO/privacidad`.
- [ ] Términos del servicio: `https://TU-DOMINIO/terminos`.
- [ ] Dominio autorizado: `TU-DOMINIO` (el dominio raíz, no un subdominio suelto).
- [ ] Datos de contacto del desarrollador: correo de soporte.

## 2. Audiencia

- [ ] Tipo de usuario: **Externo**.
- [ ] Usuarios de prueba: agregar las cuentas de prueba mientras la app esté en "Pruebas".
- [ ] Pasar a **En producción** (no requiere dominio propio; el envío a verificación sí).

## 3. Acceso a datos (Data Access)

- [ ] Agregar exactamente estos 4 permisos y ningún otro:
  - [ ] `openid`
  - [ ] `https://www.googleapis.com/auth/userinfo.email`
  - [ ] `https://www.googleapis.com/auth/userinfo.profile`
  - [ ] `https://www.googleapis.com/auth/drive.file`
- [ ] Justificación de `drive.file` (copiar):
  - ES: "Folio abre y guarda solo los PDF y archivos que el usuario elige o crea desde la app, para sincronizar su biblioteca de lectura."
  - EN: "Folio only opens and saves the PDFs and files the user picks or creates through the app, to sync their reading library."

`drive.file` figura como no sensible en la documentación de Google, así que no pide video de demostración. La verificación de marca sí se aplica a la app.

## 4. Clientes OAuth

- [ ] Cliente tipo **Aplicación web** creado.
- [ ] Orígenes de JavaScript autorizados: `https://TU-DOMINIO` y `http://localhost:5173`.
- [ ] Clave de API restringida a referrers del dominio y solo a **Google Picker API**.

## 5. Search Console

- [ ] Dominio `TU-DOMINIO` verificado en Google Search Console.
- [ ] Verificación hecha con la **misma cuenta** que es Owner o Editor del proyecto de Google Cloud.

## 6. APIs habilitadas

- [ ] Google Drive API.
- [ ] Google Picker API.

## 7. Enviar y responder

- [ ] Enviar la app a verificación desde Google Auth Platform (solo con dominio verificado y app en producción).
- [ ] Revisar el correo de Google y responder dentro del plazo que indique.
- [ ] Si Google pide aclaraciones, responder con la información de este documento; no inventar datos.

Plazos: Google indica que la revisión automática de marca suele terminar en minutos y la manual en unos días hábiles. No tomar esos números como garantía. Un resultado de verificación compatible vale 7 días: publicar dentro de ese plazo o repetir la verificación. Mientras la verificación está en curso no se pueden cambiar los datos de marca.

## Referencias oficiales

- Verificación de marca: developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification
- Alcances de Drive (`drive.file` no sensible): developers.google.com/workspace/drive/api/guides/api-specific-auth
