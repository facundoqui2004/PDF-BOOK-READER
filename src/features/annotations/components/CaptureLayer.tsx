import { useRef, useState } from 'react';
import type { NormalizedRect } from '@/db/types';

/** Smaller drags (in screen pixels) are treated as accidental clicks. */
const MIN_SIZE_PX = 12;

interface Point {
  x: number;
  y: number;
}

interface CaptureLayerProps {
  pageNumber: number;
  onCapture: (pageNumber: number, rect: NormalizedRect, release: Point) => void;
}

function toRect(a: Point, b: Point): NormalizedRect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

/** Covers one page while capture mode is on and lets the user drag a region. */
export function CaptureLayer({ pageNumber, onCapture }: CaptureLayerProps) {
  const startRef = useRef<Point | null>(null);
  const [rect, setRect] = useState<NormalizedRect | null>(null);

  const toPagePoint = (e: React.PointerEvent<HTMLDivElement>): Point => {
    const box = e.currentTarget.getBoundingClientRect();
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    return {
      x: clamp((e.clientX - box.left) / box.width),
      y: clamp((e.clientY - box.top) / box.height),
    };
  };

  const reset = () => {
    startRef.current = null;
    setRect(null);
  };

  return (
    // data-annotation-popover keeps text selection and page clicks out of the way
    <div
      data-capture-layer
      data-annotation-popover
      className="pointer-events-auto absolute inset-0 cursor-crosshair touch-none overflow-hidden select-none"
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        startRef.current = toPagePoint(e);
      }}
      onPointerMove={(e) => {
        if (startRef.current) setRect(toRect(startRef.current, toPagePoint(e)));
      }}
      onPointerCancel={reset}
      onPointerUp={(e) => {
        if (!startRef.current) return;
        const selected = toRect(startRef.current, toPagePoint(e));
        const box = e.currentTarget.getBoundingClientRect();
        reset();
        if (
          selected.width * box.width < MIN_SIZE_PX ||
          selected.height * box.height < MIN_SIZE_PX
        ) {
          return;
        }
        onCapture(pageNumber, selected, { x: e.clientX, y: e.clientY });
      }}
    >
      {rect ? (
        <div
          className="absolute border-2 border-primary"
          style={{
            left: `${rect.x * 100}%`,
            top: `${rect.y * 100}%`,
            width: `${rect.width * 100}%`,
            height: `${rect.height * 100}%`,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.35)',
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/10" />
      )}
    </div>
  );
}
