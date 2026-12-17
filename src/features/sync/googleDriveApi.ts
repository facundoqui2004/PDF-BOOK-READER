import { BRAND } from '@/lib/brand';
import { GoogleAuthError } from './googleAuth';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const RESUMABLE_THRESHOLD_BYTES = 2 * 1024 * 1024;

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType?: string;
  modifiedTime?: string;
  size?: string;
}

export interface DriveContainerStructure {
  rootFolderId: string;
  pdfsFolderId: string;
  coversFolderId: string;
}

function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/** fetch que convierte cualquier fallo de red en GoogleAuthError 'offline'. */
async function networkFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new GoogleAuthError('offline');
  }
}

async function driveFetch(
  url: string,
  token: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const response = await networkFetch(url, { ...init, headers });

  if (response.status === 401) {
    throw new GoogleAuthError('expired');
  }
  return response;
}

export async function getDriveFileMeta(
  token: string,
  fileId: string,
): Promise<DriveFileMeta> {
  const url = new URL(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`);
  url.searchParams.set('fields', 'id,name,mimeType,size');
  const res = await driveFetch(url.toString(), token);
  if (!res.ok) {
    throw new Error(
      `No se pudo leer el archivo desde Google Drive (HTTP ${res.status}).`,
    );
  }
  return (await res.json()) as DriveFileMeta;
}

export interface GoogleUserProfile {
  email?: string;
  name?: string;
  picture?: string;
}

export async function fetchGoogleUserProfile(
  token: string,
): Promise<GoogleUserProfile> {
  try {
    const res = await driveFetch(
      'https://www.googleapis.com/oauth2/v3/userinfo',
      token,
    );
    if (!res.ok) return {};
    const data = (await res.json()) as GoogleUserProfile;
    return {
      email: data.email,
      name: data.name,
      picture: data.picture,
    };
  } catch {
    return {};
  }
}

export async function findOrCreateFolder(
  token: string,
  name: string,
  parentId?: string,
): Promise<string> {
  const safeName = escapeDriveQuery(name.trim() || BRAND.driveFolderName);
  const parentClause = parentId
    ? ` and '${escapeDriveQuery(parentId)}' in parents`
    : ` and 'root' in parents`;
  const q = `mimeType='${FOLDER_MIME}' and name='${safeName}' and trashed=false${parentClause}`;

  const searchUrl = new URL(`${DRIVE_API_BASE}/files`);
  searchUrl.searchParams.set('q', q);
  searchUrl.searchParams.set('fields', 'files(id,name)');
  searchUrl.searchParams.set('pageSize', '5');

  const searchRes = await driveFetch(searchUrl.toString(), token);
  if (!searchRes.ok) {
    throw new Error(
      `No se pudo buscar la carpeta "${name}" en Google Drive (HTTP ${searchRes.status}).`,
    );
  }

  const searchData = (await searchRes.json()) as { files?: DriveFileMeta[] };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  // Create container folder
  const body: Record<string, unknown> = {
    name: name.trim() || BRAND.driveFolderName,
    mimeType: FOLDER_MIME,
  };
  if (parentId) {
    body.parents = [parentId];
  }

  const createRes = await driveFetch(`${DRIVE_API_BASE}/files?fields=id`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!createRes.ok) {
    throw new Error(
      `No se pudo crear la carpeta "${name}" en Google Drive (HTTP ${createRes.status}).`,
    );
  }

  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function ensureDriveContainer(
  token: string,
  folderName: string,
): Promise<DriveContainerStructure> {
  const rootFolderId = await findOrCreateFolder(token, folderName);
  const [pdfsFolderId, coversFolderId] = await Promise.all([
    findOrCreateFolder(token, 'pdfs', rootFolderId),
    findOrCreateFolder(token, 'covers', rootFolderId),
  ]);

  return { rootFolderId, pdfsFolderId, coversFolderId };
}

export async function listFilesInFolder(
  token: string,
  folderId: string,
): Promise<DriveFileMeta[]> {
  const all: DriveFileMeta[] = [];
  let pageToken: string | undefined;

  do {
    const url = new URL(`${DRIVE_API_BASE}/files`);
    url.searchParams.set(
      'q',
      `'${escapeDriveQuery(folderId)}' in parents and trashed=false and mimeType!='${FOLDER_MIME}'`,
    );
    url.searchParams.set(
      'fields',
      'nextPageToken,files(id,name,mimeType,modifiedTime,size)',
    );
    url.searchParams.set('pageSize', '200');
    if (pageToken) {
      url.searchParams.set('pageToken', pageToken);
    }

    const res = await driveFetch(url.toString(), token);
    if (!res.ok) {
      throw new Error(
        `Error listando archivos de Google Drive (HTTP ${res.status}).`,
      );
    }

    const data = (await res.json()) as {
      files?: DriveFileMeta[];
      nextPageToken?: string;
    };
    if (data.files) {
      all.push(...data.files);
    }
    pageToken = data.nextPageToken;
  } while (pageToken);

  return all;
}

export async function downloadDriveBlob(
  token: string,
  fileId: string,
): Promise<Blob> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    token,
  );
  if (!res.ok) {
    throw new Error(
      `No se pudo descargar el archivo desde Google Drive (HTTP ${res.status}).`,
    );
  }
  return res.blob();
}

export async function downloadDriveJson<T>(
  token: string,
  fileId: string,
): Promise<T> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    token,
  );
  if (!res.ok) {
    throw new Error(
      `No se pudo leer el estado de sincronización (HTTP ${res.status}).`,
    );
  }
  return (await res.json()) as T;
}

export async function uploadDriveFile(
  token: string,
  options: {
    name: string;
    mimeType: string;
    parentId: string;
    content: Blob | string;
    existingFileId?: string;
  },
): Promise<string> {
  const blob =
    typeof options.content === 'string'
      ? new Blob([options.content], { type: options.mimeType })
      : options.content;

  // Update existing file content directly via media upload
  if (options.existingFileId) {
    const res = await driveFetch(
      `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(options.existingFileId)}?uploadType=media&fields=id`,
      token,
      {
        method: 'PATCH',
        headers: { 'Content-Type': options.mimeType },
        body: blob,
      },
    );
    if (!res.ok) {
      throw new Error(
        `No se pudo actualizar "${options.name}" en Google Drive (HTTP ${res.status}).`,
      );
    }
    const updated = (await res.json()) as { id: string };
    return updated.id;
  }

  // Use resumable upload for larger PDF blobs (>2MB) to avoid multipart memory overhead
  if (blob.size >= RESUMABLE_THRESHOLD_BYTES) {
    const initRes = await driveFetch(
      `${DRIVE_UPLOAD_BASE}/files?uploadType=resumable&fields=id`,
      token,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': options.mimeType,
          'X-Upload-Content-Length': String(blob.size),
        },
        body: JSON.stringify({
          name: options.name,
          parents: [options.parentId],
        }),
      },
    );

    if (!initRes.ok) {
      throw new Error(
        `Error iniciando subida de "${options.name}" a Google Drive (HTTP ${initRes.status}).`,
      );
    }

    const uploadUrl = initRes.headers.get('Location');
    if (!uploadUrl) {
      throw new Error('Google Drive no devolvió la URL de subida resumible.');
    }

    const putRes = await networkFetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': options.mimeType,
      },
      body: blob,
    });

    if (!putRes.ok) {
      throw new Error(
        `Error subiendo "${options.name}" a Google Drive (HTTP ${putRes.status}).`,
      );
    }

    const created = (await putRes.json()) as { id: string };
    return created.id;
  }

  // Multipart upload for small files (JSON state, WebP thumbnails, small PDFs)
  const metadata = {
    name: options.name,
    parents: [options.parentId],
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' }),
  );
  form.append('file', blob, options.name);

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id`,
    token,
    {
      method: 'POST',
      body: form,
    },
  );

  if (!res.ok) {
    throw new Error(
      `Error subiendo "${options.name}" a Google Drive (HTTP ${res.status}).`,
    );
  }

  const created = (await res.json()) as { id: string };
  return created.id;
}

const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
/** Límite de Drive para uploadType=multipart es 5 MB; usamos 4 MB como umbral de "demasiado grande". */
const GOOGLE_DOC_SIZE_HINT_BYTES = 4 * 1024 * 1024;
const TOO_MANY_IMAGES_MESSAGE =
  'El documento es demasiado grande para Google Docs (probablemente hay demasiadas capturas). Descargá el .md en su lugar.';

/**
 * Crea un Google Doc nuevo a partir de HTML: Drive convierte el HTML al formato de Docs.
 * Usa multipart igual que uploadDriveFile. Un 401 se lanza antes de crear el archivo,
 * así que reintentar con otro token es seguro (no duplica el documento).
 */
export async function createGoogleDoc(
  token: string,
  options: { title: string; html: string; parentId: string },
): Promise<{ id: string; url: string }> {
  const name = options.title.trim() || BRAND.name;
  const metadata = {
    name,
    mimeType: GOOGLE_DOC_MIME,
    parents: [options.parentId],
  };

  const content = new Blob([options.html], {
    type: 'text/html;charset=UTF-8',
  });

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' }),
  );
  form.append('file', content, `${name}.html`);

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,webViewLink`,
    token,
    {
      method: 'POST',
      body: form,
    },
  );

  if (!res.ok) {
    if (
      res.status === 413 ||
      (res.status === 400 && content.size > GOOGLE_DOC_SIZE_HINT_BYTES)
    ) {
      throw new Error(TOO_MANY_IMAGES_MESSAGE);
    }
    throw new Error(
      `No se pudo crear el documento en Google Docs (HTTP ${res.status}).`,
    );
  }

  const created = (await res.json()) as { id: string; webViewLink?: string };
  return {
    id: created.id,
    url:
      created.webViewLink ??
      `https://docs.google.com/document/d/${encodeURIComponent(created.id)}/edit`,
  };
}

export async function deleteDriveFile(
  token: string,
  fileId: string,
): Promise<void> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`,
    token,
    { method: 'DELETE' },
  );
  if (!res.ok && res.status !== 404) {
    throw new Error(
      `No se pudo eliminar archivo en Google Drive (HTTP ${res.status}).`,
    );
  }
}
