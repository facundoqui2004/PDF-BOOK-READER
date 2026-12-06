import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { LibraryView } from '@/features/library/LibraryView';
import {
  SettingsDialog,
  type SettingsTabId,
} from '@/features/settings/SettingsDialog';

const ReaderView = lazy(() => import('@/features/reader/ReaderView'));

function readDocumentIdFromHash(): string | null {
  const match = window.location.hash.match(/^#doc=([a-zA-Z0-9-]+)$/);
  return match ? match[1] : null;
}

export function App() {
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(() =>
    readDocumentIdFromHash(),
  );
  const [settingsState, setSettingsState] = useState<{
    open: boolean;
    tab: SettingsTabId;
  }>({ open: false, tab: 'reading' });

  useEffect(() => {
    const handleHashChange = () => {
      setActiveDocumentId(readDocumentIdFromHash());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const openDocument = useCallback((id: string) => {
    window.location.hash = `doc=${id}`;
    setActiveDocumentId(id);
  }, []);

  const closeDocument = useCallback(() => {
    if (window.location.hash) {
      window.history.pushState(null, '', window.location.pathname);
    }
    setActiveDocumentId(null);
  }, []);

  const openSettings = useCallback((tab: SettingsTabId = 'reading') => {
    setSettingsState({ open: true, tab });
  }, []);

  return (
    <>
      {activeDocumentId ? (
        <Suspense
          fallback={
            <div className="flex h-screen items-center justify-center gap-2 bg-background text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin text-primary" />
              Cargando visor PDF...
            </div>
          }
        >
          <ReaderView
            key={activeDocumentId}
            documentId={activeDocumentId}
            onBack={closeDocument}
            onOpenSettings={openSettings}
          />
        </Suspense>
      ) : (
        <LibraryView
          onOpenDocument={openDocument}
          onOpenSettings={openSettings}
        />
      )}

      <SettingsDialog
        key={settingsState.open ? settingsState.tab : 'closed'}
        open={settingsState.open}
        defaultTab={settingsState.tab}
        onOpenChange={(open) =>
          setSettingsState((prev) => ({ ...prev, open }))
        }
      />
    </>
  );
}

export default App;
