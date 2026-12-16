import { BRAND } from '@/lib/brand';

export type ThemeMode = 'light' | 'dark' | 'sepia';
export type FitMode = 'custom' | 'page-width' | 'page-fit';
export type ViewMode = 'continuous' | 'single-page';
export type HighlightColor =
  | 'red'
  | 'orange'
  | 'green'
  | 'yellow'
  | 'blue'
  | 'purple';
/** What a highlight means in the Markdown export and in the summary. */
export type HighlightRole = 'heading1' | 'heading2' | 'text' | 'example' | 'key';

export interface HighlightLabel {
  name: string;
  role: HighlightRole;
}

export type HighlightLabels = Record<HighlightColor, HighlightLabel>;
export type TranslationProviderId = 'mymemory' | 'libretranslate' | 'deepl';

export interface ReadingProgress {
  currentPage: number;
  scrollOffsetRatio: number;
  zoom: number;
  fitMode: FitMode;
  viewMode?: ViewMode;
  percentage: number;
}

export interface FolderRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface DocumentRecord {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  folderId?: string;
  coverBlob?: Blob;
  progress: ReadingProgress;
  /** Study summary in Markdown, written or pasted by the user. */
  summary?: string;
  summaryUpdatedAt?: number;
  /** Id del archivo en el Drive del usuario (si se abrió con Google Picker). Se sincroniza. */
  driveFileId?: string;
  /**
   * SOLO LOCAL, nunca se sube a Drive. true si el archivo llegó a este
   * dispositivo desde Drive (Picker o descarga de sincronización). Al desconectar
   * se borran estos documentos del dispositivo; los importados desde el equipo no.
   */
  fromDrive?: boolean;
  createdAt: number;
  lastOpenedAt: number;
}

export interface DocumentFileRecord {
  id: string;
  blob: Blob;
}

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HighlightRecord {
  id: string;
  documentId: string;
  pageNumber: number;
  /** 'capture' is an image region (rects[0]) with no text. Default: text. */
  kind?: 'text' | 'capture';
  color: HighlightColor;
  selectedText: string;
  note?: string;
  rects: NormalizedRect[];
  /** Character offset within the page text, used to keep reading order. */
  textOrder?: number;
  createdAt: number;
  updatedAt: number;
}

export interface SyncTombstoneRecord {
  id: string;
  entityType: 'document' | 'highlight' | 'folder';
  deletedAt: number;
}

export interface TranslationSettings {
  provider: TranslationProviderId;
  sourceLang: string;
  targetLang: string;
  libreTranslateUrl: string;
  deeplApiKey: string;
  deeplApiPlan: 'free' | 'pro';
  deeplCorsProxyUrl: string;
}

export interface CloudSyncSettings {
  folderName: string;
  autoSync: boolean;
  connectedEmail?: string;
  connectedName?: string;
  connectedPicture?: string;
  rootFolderId?: string;
  lastSyncedAt?: number;
  /** true cuando el usuario concedió drive.file (permiso de Drive habilitado). */
  driveEnabled?: boolean;
}

export interface AppSettingsRecord {
  id: 'app-settings';
  theme: ThemeMode;
  defaultZoom: number;
  defaultFitMode: FitMode;
  defaultViewMode: ViewMode;
  highlightLabels: HighlightLabels;
  translation: TranslationSettings;
  cloudSync: CloudSyncSettings;
}

export const DEFAULT_READING_PROGRESS: ReadingProgress = {
  currentPage: 1,
  scrollOffsetRatio: 0,
  zoom: 1.15,
  fitMode: 'page-width',
  viewMode: 'continuous',
  percentage: 0,
};

export const DEFAULT_HIGHLIGHT_LABELS: HighlightLabels = {
  red: { name: 'Encabezado 1', role: 'heading1' },
  orange: { name: 'Encabezado 2', role: 'heading2' },
  green: { name: 'Texto', role: 'text' },
  yellow: { name: 'Ejemplo', role: 'example' },
  blue: { name: 'Definición', role: 'key' },
  purple: { name: 'Importante', role: 'key' },
};

export const DEFAULT_SETTINGS: AppSettingsRecord = {
  id: 'app-settings',
  theme: 'light',
  defaultZoom: 1.15,
  defaultFitMode: 'page-width',
  defaultViewMode: 'continuous',
  highlightLabels: DEFAULT_HIGHLIGHT_LABELS,
  translation: {
    provider: 'mymemory',
    sourceLang: 'en',
    targetLang: 'es',
    libreTranslateUrl: 'https://libretranslate.com/translate',
    deeplApiKey: '',
    deeplApiPlan: 'free',
    deeplCorsProxyUrl: '',
  },
  cloudSync: {
    folderName: BRAND.driveFolderName,
    autoSync: true,
  },
};
