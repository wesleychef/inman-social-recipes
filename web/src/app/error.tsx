"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

interface ErrorPageProps {
  error: Error & { digest?: string };
  retry: () => void;
}

/** Shown when a page can't load, which is nearly always the database not running. */
export default function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => console.error(error), [error]);

  return (
    <main className="mx-auto mt-16 flex max-w-md flex-col items-start gap-3 rounded-xl bg-card p-6">
      <h1 className="text-lg font-semibold">Your kitchen didn’t load</h1>
      <p className="text-sm text-muted-foreground">
        The app couldn’t reach its database. Check that Postgres is running, then try again.
      </p>
      <Button onClick={retry}>Try again</Button>
    </main>
  );
}
