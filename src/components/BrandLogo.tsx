import { cn } from '@/lib/utils';
import { BRAND } from '@/lib/brand';

type BrandLogoSize = 'sm' | 'md' | 'lg';

interface BrandLogoProps {
  className?: string;
  size?: BrandLogoSize;
}

const SIZES: Record<BrandLogoSize, { img: string; text: string }> = {
  sm: { img: 'size-6', text: 'text-sm' },
  md: { img: 'size-9', text: 'text-base' },
  lg: { img: 'size-12', text: 'text-2xl' },
};

/**
 * Logo + nombre de marca. El nombre va sobre un resaltador amarillo
 * (token brand-highlight) con texto oscuro fijo, así se lee en claro, sepia y oscuro.
 */
export function BrandLogo({ className, size = 'md' }: BrandLogoProps) {
  const s = SIZES[size];
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <img src="/logo.svg" alt="" className={cn('shrink-0', s.img)} />
      <span
        className={cn(
          'rounded-md bg-brand-highlight px-1.5 py-0.5 font-semibold leading-none tracking-tight text-brand-highlight-foreground',
          s.text,
        )}
      >
        {BRAND.name}
      </span>
    </span>
  );
}
