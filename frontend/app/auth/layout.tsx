import { TopBar } from "@/components/TopBar";
import { ButtonLink } from "@/components/ui/Button";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <TopBar>
        <ButtonLink
          href="/join"
          variant="ghost"
          size="sm"
          className="ghost-flush-end"
        >
          Join a session
        </ButtonLink>
      </TopBar>
      <main
        id="main"
        className="flex flex-1 justify-center px-4 pt-14 pb-24 sm:items-center sm:pt-8"
      >
        <div className="w-full max-w-sm animate-rise">{children}</div>
      </main>
    </>
  );
}
