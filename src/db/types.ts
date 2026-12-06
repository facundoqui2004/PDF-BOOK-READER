export type ThemeMode = 'light' | 'dark' | 'sepia';
export type FitMode = 'custom' | 'page-width' | 'page-fit';
export type ViewMode = 'continuous' | 'single-page';
export type HighlightColor = 'yellow' | 'green' | 'blue' | 'red';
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
  color: HighlightColor;
  selectedText: string;
  note?: string;
  rects: NormalizedRect[];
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
}

export interface AppSettingsRecord {
  id: 'app-settings';
  theme: ThemeMode;
  defaultZoom: number;
  defaultFitMode: FitMode;
  defaultViewMode: ViewMode;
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

export const DEFAULT_SETTINGS: AppSettingsRecord = {
  id: 'app-settings',
  theme: 'light',
  defaultZoom: 1.15,
  defaultFitMode: 'page-width',
  defaultViewMode: 'continuous',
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
    folderName: 'Folio PDF Reader',
    autoSync: true,
  },
};
