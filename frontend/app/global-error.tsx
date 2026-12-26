"use client";

import { useEffect } from "react";
import { CrashScreen } from "@/components/CrashScreen";
import { display, mono, sans } from "./fonts";
import "./globals.css";

/*
 * Stands in for the root layout when that throws, so it brings its own
 * document. Metadata exports aren't supported here; React's <title> is.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html
      lang="en"
      className={`${sans.variable} ${display.variable} ${mono.variable}`}
    >
      <body className="flex min-h-dvh flex-col">
        <title>Something broke | Hermes</title>
        <main id="main" className="flex flex-1 flex-col">
          <CrashScreen digest={error.digest} onRetry={retry} />
        </main>
      </body>
    </html>
  );
}
