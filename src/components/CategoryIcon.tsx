import {
  BookOpen,
  Clapperboard,
  Film,
  Gamepad2,
  GraduationCap,
  Layers,
  Tv,
} from 'lucide-react';
import type { CategoryIconKind } from '../types/media';

interface CategoryIconProps {
  kind: CategoryIconKind;
  className?: string;
}

export function CategoryIcon({ kind, className = 'w-4 h-4' }: CategoryIconProps) {
  switch (kind) {
    case 'series':
      return <Tv className={className} aria-hidden="true" />;
    case 'movie':
      return <Film className={className} aria-hidden="true" />;
    case 'book':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'anime':
      return <Clapperboard className={className} aria-hidden="true" />;
    case 'game':
      return <Gamepad2 className={className} aria-hidden="true" />;
    case 'course':
      return <GraduationCap className={className} aria-hidden="true" />;
    case 'other':
    default:
      return <Layers className={className} aria-hidden="true" />;
  }
}
