import { Suspense } from "react";
import { FreshOnVisit } from "@/components/FreshOnVisit";
import { TopBar } from "@/components/TopBar";
import { ButtonLink } from "@/components/ui/Button";
import {
  JoinForm,
  JoinFormSkeleton,
  RunningSessionBanner,
} from "@/features/join/JoinForm";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/join",
  title: "Join a session",
  description:
    "Join a live Hermes quiz with the six-character code on the host's screen. No account needed.",
});

export default function JoinPage() {
  return (
    <>
      <TopBar>
        <ButtonLink
          href="/auth/login"
          variant="ghost"
          size="sm"
          className="ghost-flush-end"
        >
          Host sign in
        </ButtonLink>
      </TopBar>
      <main
        id="main"
        className="flex flex-1 justify-center px-4 pt-14 pb-24 sm:items-center sm:pt-8"
      >
        <div className="w-full max-w-md animate-rise">
          <FreshOnVisit>
            <RunningSessionBanner />
            <h1 className="display display-tight text-4xl leading-[0.95] text-foreground sm:text-5xl">
              Join a session
            </h1>
            <p className="mt-2 text-muted">
              Enter the code on the host&apos;s screen.
            </p>
            <Suspense fallback={<JoinFormSkeleton />}>
              <JoinForm />
            </Suspense>
          </FreshOnVisit>
        </div>
      </main>
    </>
  );
}
