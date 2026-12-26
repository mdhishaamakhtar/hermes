import { FreshOnVisit } from "@/components/FreshOnVisit";
import { LoginForm } from "@/features/auth/AuthForms";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/auth/login",
  title: "Sign in",
  description:
    "Sign in or create a host account to build quizzes and run live Hermes sessions.",
});

export default function LoginPage() {
  return (
    <FreshOnVisit>
      <LoginForm />
    </FreshOnVisit>
  );
}
