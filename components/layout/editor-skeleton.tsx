import { Skeleton } from "@/components/ui/skeleton";

export function EditorSkeleton() {
  return (
    <div className="-m-4 flex h-[calc(100svh-3.5rem)] flex-col bg-background md:-m-6" aria-busy="true" aria-label="Po ngarkohet">
      <div className="flex h-12 items-center gap-2 border-b px-3">
        <Skeleton className="h-8 w-8" />
        <Skeleton className="h-5 w-64 max-w-full" />
      </div>
      <Skeleton className="m-3 flex-1 rounded-xl" />
    </div>
  );
}
