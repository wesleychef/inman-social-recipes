import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <main className="mx-auto mt-16 flex max-w-md flex-col items-start gap-3 rounded-xl bg-card p-6">
      <h1 className="text-lg font-semibold">That page isn’t here</h1>
      <p className="text-sm text-muted-foreground">
        It may have been deleted. Deleted recipes stay in the Trash for 90 days.
      </p>
      <Button asChild>
        <Link href="/recipes">Go to recipes</Link>
      </Button>
    </main>
  );
}
