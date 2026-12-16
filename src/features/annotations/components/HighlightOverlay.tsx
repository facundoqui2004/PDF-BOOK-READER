import { memo } from 'react';
import { MessageSquareText } from 'lucide-react';
import type { HighlightRecord } from '@/db/types';
import { getHighlightColor } from '../constants';
import { isCapture } from '../utils/captureImages';

interface HighlightOverlayProps {
  highlights: HighlightRecord[];
  focusedHighlightId?: string | null;
}

export const HighlightOverlay = memo(function HighlightOverlay({
  highlights,
  focusedHighlightId = null,
}: HighlightOverlayProps) {
  if (highlights.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {highlights.map((highlight) => {
        const styleCfg = getHighlightColor(highlight.color);
        const isFocused = focusedHighlightId === highlight.id;
        const firstRect = highlight.rects[0];
        const capture = isCapture(highlight);

        return (
          <div key={highlight.id} data-highlight-id={highlight.id}>
            {highlight.rects.map((rect, idx) => (
              <div
                key={idx}
                className={`absolute rounded-[2px] transition-shadow duration-300 mix-blend-multiply dark:mix-blend-normal ${
                  isFocused ? 'animate-pulse' : ''
                } ${capture ? 'border-2 border-dashed border-primary/60' : ''}`}
                style={{
                  left: `${rect.x * 100}%`,
                  top: `${rect.y * 100}%`,
                  width: `${rect.width * 100}%`,
                  height: `${rect.height * 100}%`,
                  backgroundColor: capture ? undefined : styleCfg.overlayBg,
                  boxShadow: isFocused
                    ? `0 0 0 2px ${styleCfg.overlayActiveRing}`
                    : undefined,
                }}
              />
            ))}

            {highlight.note && firstRect && (
              <div
                className="absolute flex size-4 items-center justify-center rounded-full bg-card text-foreground shadow-sm ring-1 ring-border"
                style={{
                  left: `calc(${Math.min(0.97, firstRect.x + firstRect.width) * 100}% + 2px)`,
                  top: `calc(${firstRect.y * 100}% - 4px)`,
                }}
              >
                <MessageSquareText className="size-2.5 text-primary" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});
