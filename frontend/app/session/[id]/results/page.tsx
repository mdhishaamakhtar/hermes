import type { Metadata } from "next";
import { FreshOnVisit } from "@/components/FreshOnVisit";
import { ResultsClient } from "@/features/session/results/ResultsClient";

export const metadata: Metadata = {
  title: "Your results",
};

export default function ResultsPage() {
  return (
    <FreshOnVisit>
      <ResultsClient />
    </FreshOnVisit>
  );
}
