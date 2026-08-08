"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-4 text-center">
      <h2 className="text-xl font-bold">Une erreur est survenue</h2>
      <p className="text-sm text-muted-foreground max-w-sm">{error.message}</p>
      <div className="flex gap-3">
        <Button variant="outline" onClick={reset}>Réessayer</Button>
        <Button asChild><Link href="/">Accueil</Link></Button>
      </div>
    </div>
  );
}
