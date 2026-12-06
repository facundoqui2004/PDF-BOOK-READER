import { useEffect, useState } from 'react';
import {
  Cloud,
  CloudCheck,
  ExternalLink,
  Eye,
  EyeOff,
  Languages,
  LogOut,
  Moon,
  RefreshCw,
  ScrollText,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '@/app/ThemeProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  getEffectiveGoogleClientId,
  settingsRepo,
} from '@/db/repositories/settings.repo';
import {
  DEFAULT_SETTINGS,
  type AppSettingsRecord,
  type FitMode,
  type ThemeMode,
  type TranslationProviderId,
} from '@/db/types';
import { useGoogleDriveSync } from '@/features/sync/GoogleDriveSyncProvider';
import {
  SOURCE_LANGUAGE_OPTIONS,
  SUPPORTED_LANGUAGES,
} from '@/features/translation/types';
import { formatLastOpened } from '@/lib/format';

export type SettingsTabId = 'reading' | 'translation' | 'sync';

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: SettingsTabId;
}

const THEME_ITEMS: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'sepia', label: 'Sepia', icon: ScrollText },
  { value: 'dark', label: 'Oscuro', icon: Moon },
];

export function SettingsDialog({
  open,
  onOpenChange,
  defaultTab = 'reading',
}: SettingsDialogProps) {
  const { theme, setTheme } = useTheme();
  const driveSync = useGoogleDriveSync();

  const [form, setForm] = useState<AppSettingsRecord>(DEFAULT_SETTINGS);
  const [showApiKey, setShowApiKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();

  useEffect(() => {
    if (!open) return;
    let active = true;
    settingsRepo.get().then((loaded) => {
      if (active) {
        setForm(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, [open]);

  const persistForm = async () => {
    await settingsRepo.update({
      theme,
      defaultFitMode: form.defaultFitMode,
      defaultZoom: form.defaultZoom,
      translation: form.translation,
      cloudSync: {
        googleClientId: form.cloudSync.googleClientId.trim(),
        folderName: form.cloudSync.folderName.trim() || 'Folio PDF Reader',
        autoSync: form.cloudSync.autoSync,
      },
    });
    await driveSync.refreshConfig();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await persistForm();
      toast.success('Configuración guardada.');
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConnectDriveNow = async () => {
    await persistForm();
    const effectiveId = getEffectiveGoogleClientId(form.cloudSync);
    if (!effectiveId) {
      toast.error('Ingresa primero tu Google OAuth Client ID.');
      return;
    }
    await driveSync.connectAndSync();
  };

  const driveFolderUrl = driveSync.cloudSync.rootFolderId
    ? `https://drive.google.com/drive/folders/${driveSync.cloudSync.rootFolderId}`
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={handleSave}>
          <DialogHeader>
            <DialogTitle>Configuración</DialogTitle>
            <DialogDescription>
              Personaliza tu experiencia de lectura, traducción contextual y el
              contenedor de respaldo en Google Drive.
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue={defaultTab} className="mt-4">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="reading" className="gap-1.5 text-xs">
                <SlidersHorizontal className="size-3.5" />
                Lectura
              </TabsTrigger>
              <TabsTrigger value="translation" className="gap-1.5 text-xs">
                <Languages className="size-3.5" />
                Traducción
              </TabsTrigger>
              <TabsTrigger value="sync" className="gap-1.5 text-xs">
                <Cloud className="size-3.5" />
                Google Drive
              </TabsTrigger>
            </TabsList>

            {/* Reading & Theme Tab */}
            <TabsContent value="reading" className="mt-4 space-y-5">
              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Tema de interfaz y lectura
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {THEME_ITEMS.map(({ value, label, icon: Icon }) => (
                    <Button
                      key={value}
                      type="button"
                      variant={theme === value ? 'default' : 'outline'}
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setTheme(value)}
                    >
                      <Icon className="size-4" />
                      {label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Ajuste inicial para nuevos PDFs
                </label>
                <Select
                  value={form.defaultFitMode}
                  onValueChange={(v) =>
                    setForm((prev) => ({
                      ...prev,
                      defaultFitMode: v as FitMode,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="page-width">
                      Ajustar al ancho de pantalla
                    </SelectItem>
                    <SelectItem value="page-fit">
                      Ajustar página completa
                    </SelectItem>
                    <SelectItem value="custom">Zoom fijo personalizado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {form.defaultFitMode === 'custom' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-muted-foreground">
                      Nivel de zoom inicial
                    </span>
                    <span className="font-semibold tabular-nums">
                      {Math.round(form.defaultZoom * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={2.0}
                    step={0.05}
                    value={form.defaultZoom}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        defaultZoom: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-primary"
                  />
                </div>
              )}
            </TabsContent>

            {/* Translation Tab */}
            <TabsContent value="translation" className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Idioma origen
                  </label>
                  <Select
                    value={form.translation.sourceLang}
                    onValueChange={(v) =>
                      setForm((prev) => ({
                        ...prev,
                        translation: { ...prev.translation, sourceLang: v },
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SOURCE_LANGUAGE_OPTIONS.map((lang) => (
                        <SelectItem key={lang.code} value={lang.code}>
                          {lang.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Idioma destino
                  </label>
                  <Select
                    value={form.translation.targetLang}
                    onValueChange={(v) =>
                      setForm((prev) => ({
                        ...prev,
                        translation: { ...prev.translation, targetLang: v },
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <SelectItem key={lang.code} value={lang.code}>
                          {lang.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Proveedor de traducción
                </label>
                <Select
                  value={form.translation.provider}
                  onValueChange={(v) =>
                    setForm((prev) => ({
                      ...prev,
                      translation: {
                        ...prev.translation,
                        provider: v as TranslationProviderId,
                      },
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mymemory">
                      MyMemory (Gratuita · recomendada sin API Key)
                    </SelectItem>
                    <SelectItem value="libretranslate">
                      LibreTranslate (Servidor personalizado / open-source)
                    </SelectItem>
                    <SelectItem value="deepl">
                      DeepL API (Mayor precisión · requiere API Key)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {form.translation.provider === 'libretranslate' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    URL del endpoint LibreTranslate
                  </label>
                  <Input
                    value={form.translation.libreTranslateUrl}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        translation: {
                          ...prev.translation,
                          libreTranslateUrl: e.target.value,
                        },
                      }))
                    }
                    placeholder="https://libretranslate.com/translate"
                  />
                </div>
              )}

              {form.translation.provider === 'deepl' && (
                <div className="space-y-3 rounded-lg border bg-muted/35 p-3">
                  <div className="grid grid-cols-[1fr_110px] gap-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">
                        DeepL API Key
                      </label>
                      <div className="relative">
                        <Input
                          type={showApiKey ? 'text' : 'password'}
                          value={form.translation.deeplApiKey}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              translation: {
                                ...prev.translation,
                                deeplApiKey: e.target.value,
                              },
                            }))
                          }
                          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx:fx"
                          className="pr-9 text-xs"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="absolute right-0.5 top-1/2 size-7 -translate-y-1/2"
                          onClick={() => setShowApiKey((prev) => !prev)}
                          aria-label={
                            showApiKey ? 'Ocultar clave' : 'Mostrar clave'
                          }
                        >
                          {showApiKey ? (
                            <EyeOff className="size-3.5" />
                          ) : (
                            <Eye className="size-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">
                        Plan
                      </label>
                      <Select
                        value={form.translation.deeplApiPlan}
                        onValueChange={(v) =>
                          setForm((prev) => ({
                            ...prev,
                            translation: {
                              ...prev.translation,
                              deeplApiPlan: v as 'free' | 'pro',
                            },
                          }))
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="free">Free</SelectItem>
                          <SelectItem value="pro">Pro</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">
                      Proxy CORS (opcional para uso directo en navegador)
                    </label>
                    <Input
                      value={form.translation.deeplCorsProxyUrl}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          translation: {
                            ...prev.translation,
                            deeplCorsProxyUrl: e.target.value,
                          },
                        }))
                      }
                      placeholder="Ej: https://tu-worker-cors.workers.dev"
                      className="text-xs"
                    />
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      Tu API Key permanece solo en IndexedDB local (nunca se sube
                      a Google Drive).
                    </p>
                  </div>
                </div>
              )}
            </TabsContent>

            {/* Google Drive Sync Tab */}
            <TabsContent value="sync" className="mt-4 space-y-4">
              {/* Connection status banner */}
              <div className="flex flex-col gap-2.5 rounded-lg border bg-muted/35 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CloudCheck
                      className={`size-4 ${
                        driveSync.hasActiveToken
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-muted-foreground'
                      }`}
                    />
                    <span className="text-xs font-semibold">
                      {driveSync.cloudSync.connectedEmail
                        ? driveSync.cloudSync.connectedEmail
                        : 'Sin cuenta conectada'}
                    </span>
                  </div>

                  <Badge variant={driveSync.hasActiveToken ? 'default' : 'secondary'}>
                    {driveSync.status === 'syncing'
                      ? 'Sincronizando...'
                      : driveSync.hasActiveToken
                        ? 'Conectado'
                        : 'Desconectado'}
                  </Badge>
                </div>

                {driveSync.progressMessage && (
                  <p className="text-xs text-primary">
                    {driveSync.progressMessage}
                  </p>
                )}

                {driveSync.lastError && (
                  <p className="text-xs text-destructive">
                    {driveSync.lastError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span>
                    {driveSync.cloudSync.lastSyncedAt
                      ? `Última sincronización: ${formatLastOpened(driveSync.cloudSync.lastSyncedAt)}`
                      : 'Guarda tus PDFs, progreso y anotaciones en tu propio Google Drive.'}
                  </span>

                  {driveFolderUrl && (
                    <a
                      href={driveFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      Abrir contenedor
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 gap-1.5 text-xs"
                    disabled={driveSync.status === 'syncing'}
                    onClick={() => void handleConnectDriveNow()}
                  >
                    <RefreshCw
                      className={`size-3.5 ${
                        driveSync.status === 'syncing' ? 'animate-spin' : ''
                      }`}
                    />
                    {driveSync.hasActiveToken
                      ? 'Sincronizar ahora'
                      : 'Conectar con Google Drive'}
                  </Button>

                  {(driveSync.hasActiveToken ||
                    driveSync.cloudSync.connectedEmail) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive"
                      onClick={() => void driveSync.disconnect()}
                    >
                      <LogOut className="size-3.5" />
                      Desconectar
                    </Button>
                  )}
                </div>
              </div>

              {/* OAuth Client ID */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-muted-foreground">
                    Google OAuth 2.0 Client ID
                  </label>
                  {envClientId && !form.cloudSync.googleClientId && (
                    <Badge variant="secondary" className="text-[10px]">
                      Cargado desde Vercel / .env
                    </Badge>
                  )}
                </div>
                <Input
                  value={form.cloudSync.googleClientId}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      cloudSync: {
                        ...prev.cloudSync,
                        googleClientId: e.target.value,
                      },
                    }))
                  }
                  placeholder={
                    envClientId
                      ? 'Usando VITE_GOOGLE_CLIENT_ID del despliegue'
                      : '1234567890-xxxx.apps.googleusercontent.com'
                  }
                  className="text-xs"
                />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Usa el permiso restringido <code>drive.file</code>: Folio solo
                  puede leer y escribir dentro de su propia carpeta contenedor.
                </p>
              </div>

              {/* Container folder name + Auto-sync toggle */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Nombre de la carpeta contenedor
                  </label>
                  <Input
                    value={form.cloudSync.folderName}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        cloudSync: {
                          ...prev.cloudSync,
                          folderName: e.target.value,
                        },
                      }))
                    }
                    placeholder="Folio PDF Reader"
                    className="text-xs"
                  />
                </div>

                <div className="flex items-end">
                  <label className="flex w-full items-center justify-between rounded-md border px-3 py-2 text-xs cursor-pointer">
                    <span className="font-medium">Auto-sincronizar</span>
                    <input
                      type="checkbox"
                      checked={form.cloudSync.autoSync}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          cloudSync: {
                            ...prev.cloudSync,
                            autoSync: e.target.checked,
                          },
                        }))
                      }
                      className="size-4 accent-primary"
                    />
                  </label>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving}>
              Guardar cambios
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
