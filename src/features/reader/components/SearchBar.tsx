import { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Loader2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { PdfSearchState } from '../hooks/usePdfSearch';

interface SearchBarProps {
  search: PdfSearchState;
}

export function SearchBar({ search }: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (search.isOpen) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [search.isOpen]);

  if (!search.isOpen) return null;

  const total = search.matches.length;
  const current = total > 0 && search.activeIndex >= 0 ? search.activeIndex + 1 : 0;

  return (
    <div
      role="search"
      aria-label="Buscar en el PDF"
      className="fixed right-4 top-16 z-40 flex items-center gap-1.5 rounded-xl border bg-popover/95 p-1.5 text-popover-foreground shadow-lg backdrop-blur-md"
    >
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
        <Input
          ref={inputRef}
          value={search.query}
          onChange={(e) => search.setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) {
                search.prevMatch();
              } else {
                search.nextMatch();
              }
            } else if (e.key === 'Escape') {
              e.preventDefault();
              search.closeSearch();
            }
          }}
          placeholder="Buscar en el PDF..."
          className="h-8 w-52 pl-8 pr-2 text-xs sm:w-64"
        />
      </div>

      <div className="flex min-w-[54px] items-center justify-center text-xs tabular-nums text-muted-foreground">
        {search.isSearching ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : search.query.trim().length >= 2 ? (
          <span>
            {current}/{total}
          </span>
        ) : null}
      </div>

      <Button
        variant="ghost"
        size="icon"
        className="size-7"
        disabled={total === 0}
        onClick={search.prevMatch}
        aria-label="Coincidencia anterior"
      >
        <ChevronUp className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-7"
        disabled={total === 0}
        onClick={search.nextMatch}
        aria-label="Siguiente coincidencia"
      >
        <ChevronDown className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-7"
        onClick={search.closeSearch}
        aria-label="Cerrar búsqueda"
      >
        <X className="size-4" />
      </Button>
    </div>
  );
}
