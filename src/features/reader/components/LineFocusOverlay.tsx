import { memo } from 'react';
import type { PageLineBand } from '../utils/pageLines';

interface LineFocusOverlayProps {
  line: PageLineBand;
}

export const LineFocusOverlay = memo(function LineFocusOverlay({
  line,
}: LineFocusOverlayProps) {
  const topPct = Math.max(0, Math.min(100, line.y * 100));
  const heightPct = Math.max(0.8, Math.min(100 - topPct, line.height * 100));
  const bottomStartPct = Math.min(100, topPct + heightPct);

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Top dimmed veil */}
      <div
        className="absolute inset-x-0 top-0 bg-slate-950/28 transition-[height] duration-150 ease-out dark:bg-black/48 sepia:bg-[#2c1f10]/26"
        style={{ height: `${topPct}%` }}
      />

      {/* Focused active line band */}
      <div
        data-active-reading-line="true"
        className="absolute inset-x-0 border-y border-primary/25 bg-amber-300/10 transition-[top,height] duration-150 ease-out dark:border-sky-300/30 dark:bg-sky-300/10 sepia:border-amber-800/30 sepia:bg-amber-600/10"
        style={{
          top: `${topPct}%`,
          height: `${heightPct}%`,
        }}
      >
        {/* Subtle left accent marker to anchor the eye at the line start */}
        <div className="absolute inset-y-0 left-0 w-[3px] bg-primary/75 dark:bg-sky-300/80" />
      </div>

      {/* Bottom dimmed veil */}
      <div
        className="absolute inset-x-0 bottom-0 bg-slate-950/28 transition-[top] duration-150 ease-out dark:bg-black/48 sepia:bg-[#2c1f10]/26"
        style={{ top: `${bottomStartPct}%` }}
      />
    </div>
  );
});
