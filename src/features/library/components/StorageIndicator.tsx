import { useEffect, useState } from 'react';
import { HardDrive } from 'lucide-react';
import { formatFileSize } from '@/lib/format';

interface StorageIndicatorProps {
  refreshTrigger: number;
}

export function StorageIndicator({ refreshTrigger }: StorageIndicatorProps) {
  const [usage, setUsage] = useState<{ used: number; quota?: number } | null>(
    null,
  );

  useEffect(() => {
    if (!navigator.storage?.estimate) return;
    let cancelled = false;

    navigator.storage
      .estimate()
      .then((est) => {
        if (!cancelled && typeof est.usage === 'number') {
          setUsage({ used: est.usage, quota: est.quota });
        }
      })
      .catch(() => {
        // Ignore quota API unavailability
      });

    return () => {
      cancelled = true;
    };
  }, [refreshTrigger]);

  if (!usage) return null;

  return (
    <div
      className="hidden sm:inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground"
      title={
        usage.quota
          ? `Almacenamiento local utilizado: ${formatFileSize(usage.used)} de ${formatFileSize(usage.quota)}`
          : `Almacenamiento local utilizado: ${formatFileSize(usage.used)}`
      }
    >
      <HardDrive className="size-3.5" />
      <span>{formatFileSize(usage.used)} en local</span>
    </div>
  );
}
