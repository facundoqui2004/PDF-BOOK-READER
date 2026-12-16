import { useSyncExternalStore } from 'react';

/**
 * Ruteo mínimo sin librerías: History API + popstate.
 * Las rutas viven en el pathname; el lector sigue usando el hash `#doc=ID`.
 */

export type PageId = 'root' | 'library' | 'privacy' | 'terms';

const PAGE_BY_PATH: Record<string, PageId> = {
  '/': 'root',
  '/biblioteca': 'library',
  '/privacidad': 'privacy',
  '/privacy': 'privacy',
  '/terminos': 'terms',
  '/terms': 'terms',
};

/** Rutas desconocidas se tratan como '/' (inicio o biblioteca según los datos). */
export function resolvePage(pathname: string): PageId {
  const normalized =
    pathname.length > 1 ? pathname.replace(/\/+$/, '').toLowerCase() : pathname;
  return PAGE_BY_PATH[normalized] ?? 'root';
}

export interface LocationSnapshot {
  pathname: string;
  /** Cambia solo cuando cambia el pathname (no con el hash). */
  id: number;
}

const listeners = new Set<() => void>();
let snapshot: LocationSnapshot = {
  pathname: window.location.pathname,
  id: 0,
};

function getSnapshot(): LocationSnapshot {
  const pathname = window.location.pathname;
  if (pathname !== snapshot.pathname) {
    snapshot = { pathname, id: snapshot.id + 1 };
  }
  return snapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

function emit(): void {
  for (const listener of listeners) listener();
}

/** Ubicación actual; se actualiza con navigate() y con back/forward. */
export function useLocation(): LocationSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Navega a una ruta interna con pushState (o replaceState) y sube al inicio
 * si cambia la página. Los enlaces externos no pasan por acá.
 */
export function navigate(href: string, options?: { replace?: boolean }): void {
  const target = new URL(href, window.location.href);
  if (target.href === window.location.href) return;

  const pathChanged = target.pathname !== window.location.pathname;
  if (options?.replace) {
    window.history.replaceState(null, '', target.href);
  } else {
    window.history.pushState(null, '', target.href);
  }
  if (pathChanged) window.scrollTo(0, 0);
  emit();
}
