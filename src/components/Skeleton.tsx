import React from 'react';

type SkeletonProps = {
  className?: string;
  style?: React.CSSProperties;
};

function cx(...parts: Array<string | undefined | false | null>): string {
  return parts.filter(Boolean).join(' ');
}

export const Skeleton: React.FC<SkeletonProps> = ({ className, style }) => (
  <div
    aria-hidden="true"
    className={cx('animate-pulse rounded-md bg-slate-200/80', className)}
    style={style}
  />
);

export const SkeletonCircle: React.FC<SkeletonProps & { size?: number }> = ({
  className,
  style,
  size = 40,
}) => (
  <div
    aria-hidden="true"
    className={cx('animate-pulse rounded-full bg-slate-200/80 shrink-0', className)}
    style={{ width: size, height: size, ...style }}
  />
);

export const SkeletonText: React.FC<SkeletonProps & { lines?: number; lineClassName?: string }> = ({
  className,
  style,
  lines = 3,
  lineClassName,
}) => (
  <div className={cx('flex flex-col gap-2', className)} style={style} aria-hidden="true">
    {Array.from({ length: lines }).map((_, i) => (
      <div
        key={i}
        className={cx(
          'animate-pulse rounded bg-slate-200/80 h-3',
          i === lines - 1 && lines > 1 ? 'w-2/3' : 'w-full',
          lineClassName
        )}
      />
    ))}
  </div>
);

export const SkeletonCard: React.FC<SkeletonProps> = ({ className, style }) => (
  <div
    aria-hidden="true"
    className={cx('animate-pulse rounded-2xl bg-slate-200/60 p-4', className)}
    style={style}
  >
    <div className="flex items-center gap-3 mb-3">
      <div className="w-10 h-10 rounded-full bg-slate-300/70" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-2/3 rounded bg-slate-300/70" />
        <div className="h-3 w-1/2 rounded bg-slate-300/70" />
      </div>
    </div>
    <div className="space-y-2">
      <div className="h-3 w-full rounded bg-slate-300/70" />
      <div className="h-3 w-5/6 rounded bg-slate-300/70" />
    </div>
  </div>
);

export const SkeletonTableRows: React.FC<{ rows?: number; cols?: number; className?: string }> = ({
  rows = 5,
  cols = 4,
  className,
}) => (
  <div className={cx('flex flex-col gap-3', className)} aria-hidden="true">
    {Array.from({ length: rows }).map((_, r) => (
      <div key={r} className="flex items-center gap-3">
        {Array.from({ length: cols }).map((__, c) => (
          <div
            key={c}
            className={cx(
              'animate-pulse rounded bg-slate-200/80 h-4',
              c === 0 ? 'w-10 shrink-0' : 'flex-1'
            )}
          />
        ))}
      </div>
    ))}
  </div>
);

export const ProductGridSkeleton: React.FC<{ count?: number; className?: string }> = ({
  count = 12,
  className,
}) => (
  <div
    className={cx(
      'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3',
      className
    )}
    aria-hidden="true"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="rounded-xl border border-slate-200/60 bg-white/40 p-3 flex flex-col gap-2">
        <div className="animate-pulse rounded-lg bg-slate-200/80 aspect-square w-full" />
        <div className="animate-pulse rounded bg-slate-200/80 h-3 w-full" />
        <div className="animate-pulse rounded bg-slate-200/80 h-3 w-2/3" />
        <div className="animate-pulse rounded bg-slate-200/80 h-5 w-1/2 mt-1" />
      </div>
    ))}
  </div>
);

export const PosProductGridSkeleton: React.FC<{ count?: number }> = ({ count = 12 }) => (
  <div
    className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3"
    aria-hidden="true"
    style={{ padding: '4px' }}
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="animate-pulse rounded-xl"
        style={{
          background: 'rgba(255,255,255,0.06)',
          border: '1px solid rgba(255,255,255,0.08)',
          minHeight: 150,
          padding: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 10, height: 72, width: '100%' }} />
        <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 6, height: 10, width: '90%' }} />
        <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 6, height: 10, width: '60%' }} />
        <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: 6, height: 14, width: '50%', marginTop: 'auto' }} />
      </div>
    ))}
  </div>
);
