'use client';

export default function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={'al-skeleton rounded-lg ' + className} />;
}

export function SkeletonPage() {
  return (
    <div aria-busy="true" aria-label="Loading page" className="space-y-4">
      <Skeleton className="h-32 w-full" />
      <div className="grid grid-cols-3 gap-4">
        <Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" />
      </div>
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
