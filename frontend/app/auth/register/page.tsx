import { FreshOnVisit } from "@/components/FreshOnVisit";
import { RegisterForm } from "@/features/auth/AuthForms";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/auth/register",
  title: "Create a host account",
  description:
    "Sign in or create a host account to build quizzes and run live Hermes sessions.",
});

export default function RegisterPage() {
  return (
    <FreshOnVisit>
      <RegisterForm />
    </FreshOnVisit>
  );
}
