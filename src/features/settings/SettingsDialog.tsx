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
import { settingsRepo } from '@/db/repositories/settings.repo';
import {
  DEFAULT_SETTINGS,
  type AppSettingsRecord,
  type FitMode,
  type ThemeMode,
  type TranslationProviderId,
  type ViewMode,
} from '@/db/types';
import { LegalLinks } from '@/features/public/LegalLinks';
import {
  GoogleLogo,
  GoogleSignInButton,
} from '@/features/sync/components/GoogleAccountButton';
import { useGoogleDriveSync } from '@/features/sync/GoogleDriveSyncProvider';
import {
  SOURCE_LANGUAGE_OPTIONS,
  SUPPORTED_LANGUAGES,
} from '@/features/translation/types';
import { formatLastOpened } from '@/lib/format';
import { DataPrivacySection } from './components/DataPrivacySection';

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await settingsRepo.update({
        theme,
        defaultFitMode: form.defaultFitMode,
        defaultZoom: form.defaultZoom,
        defaultViewMode: form.defaultViewMode,
        translation: form.translation,
        cloudSync: {
          autoSync: form.cloudSync.autoSync,
        },
      });
      await driveSync.refreshConfig();
      toast.success('Configuración guardada.');
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  };

  const driveFolderUrl = driveSync.cloudSync.rootFolderId
    ? `https://drive.google.com/drive/folders/${driveSync.cloudSync.rootFolderId}`
    : null;
  const isSyncing = driveSync.status === 'syncing';
  // Sesión iniciada pero Drive nunca se habilitó (solo identidad)
  const driveNeverEnabled =
    !driveSync.hasDriveAccess &&
    !driveSync.cloudSync.driveEnabled &&
    !driveSync.cloudSync.lastSyncedAt;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <form onSubmit={handleSave}>
          <DialogHeader>
            <DialogTitle>Configuración</DialogTitle>
            <DialogDescription>
              Personalizá tu experiencia de lectura, traducción contextual y
              cuenta de Google.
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
                Cuenta Google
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
                  Modo de vista inicial para nuevos PDFs
                </label>
                <Select
                  value={form.defaultViewMode}
                  onValueChange={(v) =>
                    setForm((prev) => ({
                      ...prev,
                      defaultViewMode: v as ViewMode,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="continuous">
                      Desplazamiento continuo (predeterminado)
                    </SelectItem>
                    <SelectItem value="single-page">
                      Una página completa (con avance línea por línea)
                    </SelectItem>
                  </SelectContent>
                </Select>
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

            {/* Google Account & Drive Sync Tab */}
            <TabsContent value="sync" className="mt-4 space-y-4">
              {driveSync.isConfigured && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Folio solo accede a los PDF que elijas y a una carpeta propia en
                  tu Drive. No ve el resto de tu cuenta.
                </p>
              )}

              {!driveSync.isSignedIn ? (
                <div className="flex flex-col items-center rounded-xl border bg-muted/30 px-6 py-7 text-center">
                  <div className="mb-3 flex size-11 items-center justify-center rounded-full border bg-background shadow-xs">
                    <GoogleLogo className="size-5" />
                  </div>
                  <h3 className="text-sm font-semibold">
                    {!driveSync.isConfigured
                      ? 'Inicio de sesión con Google no configurado'
                      : driveSync.cloudSync.connectedEmail
                        ? 'Reconectá tu cuenta de Google'
                        : 'Conectá tu cuenta de Google'}
                  </h3>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                    {!driveSync.isConfigured
                      ? 'Esta instalación no tiene configurado el inicio de sesión con Google. Folio funciona igual, con todo guardado en este navegador.'
                      : driveSync.cloudSync.connectedEmail
                        ? `Tu cuenta (${driveSync.cloudSync.connectedEmail}) está recordada, pero la sesión venció. Iniciá sesión de nuevo para seguir usando Drive.`
                        : 'Iniciá sesión para usar Google Drive. Es opcional: sin cuenta, tu biblioteca queda en este navegador. Pedimos solo tu nombre, correo y foto; el acceso a Drive se pide después.'}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    <GoogleSignInButton
                      busy={isSyncing}
                      unavailable={!driveSync.isConfigured}
                      label={
                        driveSync.cloudSync.connectedEmail
                          ? 'Reconectar con Google'
                          : 'Iniciar sesión con Google'
                      }
                      onClick={() => void driveSync.signInWithGoogle()}
                    />

                    {driveSync.cloudSync.connectedEmail && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-xs text-muted-foreground"
                        disabled={isSyncing}
                        onClick={() => void driveSync.signOut()}
                      >
                        Usar otra cuenta
                      </Button>
                    )}
                  </div>

                  {driveSync.lastError && (
                    <p className="mt-3 text-xs text-destructive">
                      {driveSync.lastError}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {driveSync.cloudSync.connectedPicture ? (
                          <img
                            src={driveSync.cloudSync.connectedPicture}
                            alt={driveSync.cloudSync.connectedName || 'Google'}
                            referrerPolicy="no-referrer"
                            className="size-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex size-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                            {(
                              driveSync.cloudSync.connectedName ||
                              driveSync.cloudSync.connectedEmail ||
                              'G'
                            )
                              .charAt(0)
                              .toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {driveSync.cloudSync.connectedName || 'Cuenta Google'}
                          </p>
                          {driveSync.cloudSync.connectedEmail && (
                            <p className="truncate text-xs text-muted-foreground">
                              {driveSync.cloudSync.connectedEmail}
                            </p>
                          )}
                        </div>
                      </div>

                      {driveNeverEnabled ? (
                        <Badge
                          variant="secondary"
                          className="h-auto max-w-[45%] shrink-0 whitespace-normal text-center"
                        >
                          Sesión iniciada. Drive sin conectar
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="gap-1 shrink-0">
                          <CloudCheck className="size-3 text-emerald-700 dark:text-emerald-400" />
                          Conectado
                        </Badge>
                      )}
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

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        {driveSync.cloudSync.lastSyncedAt
                          ? `Última sincronización: ${formatLastOpened(driveSync.cloudSync.lastSyncedAt)}`
                          : driveNeverEnabled
                            ? 'Activá Drive para guardar tu biblioteca en tu cuenta.'
                            : 'Listo para sincronizar'}
                      </span>

                      {driveFolderUrl && (
                        <a
                          href={driveFolderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          Ver en Google Drive
                          <ExternalLink className="size-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 gap-1.5 text-xs"
                        disabled={isSyncing}
                        onClick={() =>
                          void driveSync.syncNow({
                            interactive: true,
                            silent: false,
                          })
                        }
                      >
                        <RefreshCw
                          className={`size-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                        />
                        {driveNeverEnabled
                          ? 'Activar sincronización con Drive'
                          : 'Sincronizar ahora'}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive"
                        disabled={isSyncing}
                        onClick={() => void driveSync.signOut()}
                      >
                        <LogOut className="size-3.5" />
                        Cerrar sesión
                      </Button>
                    </div>
                  </div>

                  {!driveNeverEnabled && (
                  <label className="flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs cursor-pointer">
                    <div>
                      <p className="font-medium">Sincronización automática</p>
                      <p className="text-[11px] text-muted-foreground">
                        Guarda tu progreso y notas en segundo plano al leer.
                      </p>
                    </div>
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
                  )}
                </div>
              )}

              <DataPrivacySection />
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

          {/* Los links navegan sin recargar: cerramos el diálogo antes */}
          <div
            className="mt-5 border-t pt-4"
            onClickCapture={() => onOpenChange(false)}
          >
            <LegalLinks />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
