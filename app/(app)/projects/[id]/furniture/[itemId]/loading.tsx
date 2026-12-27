import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <Skeleton className="h-[calc(100dvh-4rem)] min-h-[600px] rounded-lg" aria-busy="true" aria-label="Po ngarkohet" />;
}
