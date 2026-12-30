import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex flex-col gap-2.5" role="status" aria-label="Loading">
      <Skeleton className="h-12 rounded-xl bg-card" />
      <Skeleton className="h-10 rounded-xl bg-card" />
      <Skeleton className="h-64 rounded-xl bg-card" />
    </div>
  );
}
