'use client';

export default function Skeleton({ className = '' }: { className?: string }) {
  return <div className={'animate-pulse rounded-lg bg-gray-200 dark:bg-gray-800 ' + className} />;
}

export function SkeletonPage() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-32 w-full" />
      <div className="grid grid-cols-3 gap-4">
        <Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" />
      </div>
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
