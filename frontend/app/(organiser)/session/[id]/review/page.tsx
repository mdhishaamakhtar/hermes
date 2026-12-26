import type { Metadata } from "next";
import { FreshOnVisit } from "@/components/FreshOnVisit";
import { ReviewClient } from "@/features/session/results/ReviewClient";

export const metadata: Metadata = {
  title: "Session review",
};

export default function ReviewPage() {
  return (
    <FreshOnVisit>
      <ReviewClient />
    </FreshOnVisit>
  );
}
