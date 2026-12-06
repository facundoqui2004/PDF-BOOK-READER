import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';

export interface PdfSearchMatch {
  pageNumber: number;
  matchIndexInPage: number;
}

export interface PdfSearchState {
  isOpen: boolean;
  query: string;
  matches: PdfSearchMatch[];
  activeIndex: number;
  activeMatch: PdfSearchMatch | null;
  isSearching: boolean;
  openSearch: () => void;
  closeSearch: () => void;
  setQuery: (q: string) => void;
  nextMatch: () => void;
  prevMatch: () => void;
}

export function usePdfSearch(
  pdf: PDFDocumentProxy | null,
  onNavigateToPage: (pageNumber: number) => void,
): PdfSearchState {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQueryState] = useState('');
  const [matches, setMatches] = useState<PdfSearchMatch[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isSearching, setIsSearching] = useState(false);

  const pageTextCacheRef = useRef<Map<number, string>>(new Map());
  const searchRunIdRef = useRef(0);

  // Clear cache whenever PDF instance changes
  useEffect(() => {
    pageTextCacheRef.current.clear();
    setMatches([]);
    setActiveIndex(-1);
    setQueryState('');
    setIsOpen(false);
  }, [pdf]);

  const runSearch = useCallback(
    async (rawQuery: string) => {
      const runId = ++searchRunIdRef.current;
      const trimmed = rawQuery.trim();

      if (!pdf || trimmed.length < 2) {
        setMatches([]);
        setActiveIndex(-1);
        setIsSearching(false);
        return;
      }

      setIsSearching(true);
      const needle = trimmed.toLowerCase();
      const found: PdfSearchMatch[] = [];
      let jumpedToFirst = false;

      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        if (searchRunIdRef.current !== runId) return;

        let pageText = pageTextCacheRef.current.get(pageNum);
        if (pageText === undefined) {
          try {
            const page = await pdf.getPage(pageNum);
            const content = await page.getTextContent();
            pageText = content.items
              .map((item) => ('str' in item ? item.str : ''))
              .join(' ')
              .toLowerCase();
            pageTextCacheRef.current.set(pageNum, pageText);
          } catch {
            pageText = '';
          }
        }

        if (searchRunIdRef.current !== runId) return;

        let pos = 0;
        let matchIndexInPage = 0;
        while ((pos = pageText.indexOf(needle, pos)) !== -1) {
          found.push({ pageNumber: pageNum, matchIndexInPage });
          matchIndexInPage += 1;
          pos += needle.length;
        }

        // Progressive UI update every 15 pages or on first hit for 500+ page docs
        if (
          (!jumpedToFirst && found.length > 0) ||
          pageNum % 15 === 0 ||
          pageNum === pdf.numPages
        ) {
          setMatches([...found]);
          if (!jumpedToFirst && found.length > 0) {
            jumpedToFirst = true;
            setActiveIndex(0);
            onNavigateToPage(found[0].pageNumber);
          }
          // Yield to main thread to keep UI responsive
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (searchRunIdRef.current !== runId) return;

      setMatches(found);
      if (found.length === 0) {
        setActiveIndex(-1);
      }
      setIsSearching(false);
    },
    [pdf, onNavigateToPage],
  );

  // Debounce search execution while typing
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runSearch(query);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  const openSearch = useCallback(() => {
    setIsOpen(true);
  }, []);

  const closeSearch = useCallback(() => {
    searchRunIdRef.current += 1;
    setIsOpen(false);
    setQueryState('');
    setMatches([]);
    setActiveIndex(-1);
    setIsSearching(false);
  }, []);

  const nextMatch = useCallback(() => {
    if (matches.length === 0) return;
    setActiveIndex((prev) => {
      const next = (prev + 1) % matches.length;
      onNavigateToPage(matches[next].pageNumber);
      return next;
    });
  }, [matches, onNavigateToPage]);

  const prevMatch = useCallback(() => {
    if (matches.length === 0) return;
    setActiveIndex((prev) => {
      const next = (prev - 1 + matches.length) % matches.length;
      onNavigateToPage(matches[next].pageNumber);
      return next;
    });
  }, [matches, onNavigateToPage]);

  const activeMatch =
    activeIndex >= 0 && activeIndex < matches.length
      ? matches[activeIndex]
      : null;

  return {
    isOpen,
    query,
    matches,
    activeIndex,
    activeMatch,
    isSearching,
    openSearch,
    closeSearch,
    setQuery: setQueryState,
    nextMatch,
    prevMatch,
  };
}
