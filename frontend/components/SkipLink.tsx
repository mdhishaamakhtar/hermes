"use client";

/**
 * Finds the page on screen itself: pages kept alive in the background have a
 * main of their own, and "#main" would go to whichever comes first.
 */
export function SkipLink() {
  return (
    <a
      href="#main"
      onClick={(event) => {
        const main = [...document.querySelectorAll("main")].find((element) =>
          element.checkVisibility(),
        );
        if (!main) return;
        event.preventDefault();
        main.tabIndex = -1;
        main.focus();
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[var(--z-toast)] focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-on-primary"
    >
      Skip to content
    </a>
  );
}
