export function Skeleton({ w, h = 14, r, className = '', style }) {
  return <span className={`skel ${className}`} style={{ width: w, height: h, borderRadius: r, ...style }} aria-hidden="true" />;
}

export function SkeletonCard({ lines = 3, h = 120 }) {
  return (
    <div className="card" aria-hidden="true">
      <Skeleton w="40%" h={14} />
      <Skeleton w="70%" h={28} className="mt" />
      {Array.from({ length: lines - 2 }).map((_, i) => <Skeleton key={i} w={`${90 - i * 20}%`} h={12} className="mt" />)}
      <Skeleton h={h - 100 > 0 ? h - 100 : 8} className="mt" r={10} />
    </div>
  );
}

export function PageSkeleton({ children }) {
  return <div className="page" role="status" aria-label="Loading">{children}<span className="sr-only">Loading</span></div>;
}
