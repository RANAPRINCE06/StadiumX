import { cn } from '@/shared/lib/utils';

export interface SkeletonProps {
  rows?: number;
  className?: string;
}

export function Skeleton({ rows = 3, className }: SkeletonProps) {
  return (
    <div className={cn('space-y-2.5', className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={cn(
            'anim-shimmer h-3.5 rounded-lg bg-[#151D2E]',
            i === rows - 1 ? 'w-2/3' : 'w-full',
          )}
        />
      ))}
    </div>
  );
}
