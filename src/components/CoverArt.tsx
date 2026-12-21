import { useEffect, useState } from 'react';
import type { CategoryIconKind } from '../types/media';
import { sanitizeCoverUrl } from '../utils/mediaLookup';
import { CategoryIcon } from './CategoryIcon';

export type CoverSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<CoverSize, { box: string; icon: string; text: string }> = {
  xs: { box: 'h-12 w-8 rounded', icon: 'h-3.5 w-3.5', text: 'text-[10px]' },
  sm: { box: 'h-20 w-14 rounded-md', icon: 'h-5 w-5', text: 'text-xs' },
  md: { box: 'h-28 w-[76px] rounded-lg', icon: 'h-6 w-6', text: 'text-sm' },
  lg: { box: 'h-36 w-24 rounded-lg', icon: 'h-7 w-7', text: 'text-base' },
};

const FALLBACK_TONES: Record<CategoryIconKind, string> = {
  series: 'bg-fern-50 text-fern-700 dark:bg-fern-950/60 dark:text-fern-400',
  movie: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  book: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
  anime: 'bg-lime-50 text-lime-700 dark:bg-lime-950/40 dark:text-lime-400',
  game: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  course: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300',
  other: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
};

interface CoverArtProps {
  src?: string | null;
  title: string;
  kind?: CategoryIconKind;
  size?: CoverSize;
  className?: string;
}

export function CoverArt({
  src,
  title,
  kind = 'other',
  size = 'md',
  className = '',
}: CoverArtProps) {
  const safeSrc = sanitizeCoverUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  const dims = SIZE_CLASSES[size];
  const tone = FALLBACK_TONES[kind] ?? FALLBACK_TONES.other;
  const initials = title
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('')
    .slice(0, 2);

  if (safeSrc && !failed) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden border border-slate-200/80 bg-slate-100 dark:border-slate-800 dark:bg-slate-800 ${dims.box} ${className}`}
      >
        <img
          src={safeSrc}
          alt={`Обложка: ${title}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 flex-col items-center justify-center gap-1 border border-slate-200/80 dark:border-slate-800 ${dims.box} ${tone} ${className}`}
    >
      <CategoryIcon kind={kind} className={dims.icon} />
      {size !== 'xs' && initials && (
        <span className={`font-semibold tracking-wide opacity-80 ${dims.text}`}>
          {initials}
        </span>
      )}
    </div>
  );
}
