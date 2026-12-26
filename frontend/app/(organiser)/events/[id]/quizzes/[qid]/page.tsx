import type { Metadata } from "next";
import { FreshOnVisit } from "@/components/FreshOnVisit";
import { QuizEditorClient } from "@/features/quizzes/QuizEditorClient";

export const metadata: Metadata = {
  title: "Quiz editor",
};

export default function QuizEditorPage() {
  return (
    <FreshOnVisit>
      <QuizEditorClient />
    </FreshOnVisit>
  );
}
