import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Loader2 } from 'lucide-react';
import { db } from '@/db/db';
import { LibraryView } from '@/features/library/LibraryView';
import {
  SettingsDialog,
  type SettingsTabId,
} from '@/features/settings/SettingsDialog';
import { resolvePage, useLocation, type PageId } from '@/features/public/routes';
import { BRAND } from '@/lib/brand';

const ReaderView = lazy(() => import('@/features/reader/ReaderView'));
const LandingPage = lazy(() => import('@/features/public/LandingPage'));
const PrivacyPage = lazy(() => import('@/features/public/PrivacyPage'));
const TermsPage = lazy(() => import('@/features/public/TermsPage'));

type RootView = 'library' | 'landing';

const DEFAULT_TITLE = `${BRAND.name} — Lector de PDF para estudiar`;

const PAGE_TITLES: Partial<Record<PageId, string>> = {
  library: `Biblioteca — ${BRAND.name}`,
  privacy: `Política de Privacidad — ${BRAND.name}`,
  terms: `Términos de uso — ${BRAND.name}`,
};

function readDocumentIdFromHash(): string | null {
  const match = window.location.hash.match(/^#doc=([a-zA-Z0-9-]+)$/);
  return match ? match[1] : null;
}

/**
 * Decide una vez por cada visita a '/' si mostrar la biblioteca (hay datos)
 * o la página de inicio. Devuelve null mientras consulta. Cambios de hash no
 * recalculan, así la página no salta mientras se lee.
 */
function useRootView(enabled: boolean, locationId: number): RootView | null {
  const [result, setResult] = useState<{
    locationId: number;
    view: RootView;
  } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const decide = async (): Promise<RootView> => {
      try {
        const [documents, folders] = await Promise.all([
          db.documents.count(),
          db.folders.count(),
        ]);
        return documents + folders > 0 ? 'library' : 'landing';
      } catch {
        // Si IndexedDB falla, la biblioteca muestra el mismo error que ya maneja.
        return 'library';
      }
    };
    void decide().then((view) => {
      if (!cancelled) setResult({ locationId, view });
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, locationId]);

  return enabled && result?.locationId === locationId ? result.view : null;
}

function PublicFallback() {
  return <div className="min-h-screen bg-background" aria-busy="true" />;
}

export function App() {
  const location = useLocation();
  const page = resolvePage(location.pathname);
  const isLegalPage = page === 'privacy' || page === 'terms';

  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(() =>
    readDocumentIdFromHash(),
  );
  const [settingsState, setSettingsState] = useState<{
    open: boolean;
    tab: SettingsTabId;
  }>({ open: false, tab: 'reading' });

  const rootView = useRootView(page === 'root', location.id);

  useEffect(() => {
    const handleHashChange = () => {
      setActiveDocumentId(readDocumentIdFromHash());
    };
    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('popstate', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('popstate', handleHashChange);
    };
  }, []);

  const readerId = isLegalPage ? null : activeDocumentId;
  const readerOpen = readerId !== null;

  const libraryVisible =
    page === 'library' || (page === 'root' && rootView === 'library');

  useEffect(() => {
    let title = DEFAULT_TITLE;
    const titledPage: PageId | null =
      page === 'root' ? (rootView === 'library' ? 'library' : null) : page;
    if (!readerOpen && titledPage) {
      title = PAGE_TITLES[titledPage] ?? DEFAULT_TITLE;
    }
    document.title = title;
  }, [page, rootView, readerOpen]);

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

  let content: ReactNode;
  if (readerId) {
    content = (
      <Suspense
        fallback={
          <div className="flex h-screen items-center justify-center gap-2 bg-background text-sm text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" />
            Cargando visor PDF...
          </div>
        }
      >
        <ReaderView
          key={readerId}
          documentId={readerId}
          onBack={closeDocument}
          onOpenSettings={openSettings}
        />
      </Suspense>
    );
  } else if (page === 'privacy') {
    content = (
      <Suspense fallback={<PublicFallback />}>
        <PrivacyPage />
      </Suspense>
    );
  } else if (page === 'terms') {
    content = (
      <Suspense fallback={<PublicFallback />}>
        <TermsPage />
      </Suspense>
    );
  } else if (libraryVisible) {
    content = (
      <LibraryView
        onOpenDocument={openDocument}
        onOpenSettings={openSettings}
      />
    );
  } else if (page === 'root' && rootView === 'landing') {
    content = (
      <Suspense fallback={<PublicFallback />}>
        <LandingPage />
      </Suspense>
    );
  } else {
    // '/' mientras se decide entre inicio y biblioteca: sin parpadeo de la equivocada.
    content = <PublicFallback />;
  }

  const showSettings = readerOpen || libraryVisible;

  return (
    <>
      {content}

      {showSettings && (
        <SettingsDialog
          key={settingsState.open ? settingsState.tab : 'closed'}
          open={settingsState.open}
          defaultTab={settingsState.tab}
          onOpenChange={(open) =>
            setSettingsState((prev) => ({ ...prev, open }))
          }
        />
      )}
    </>
  );
}

export default App;
