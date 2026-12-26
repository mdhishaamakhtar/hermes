import type { Metadata } from "next";
import { FreshOnVisit } from "@/components/FreshOnVisit";
import { DashboardClient } from "@/features/dashboard/DashboardClient";

export const metadata: Metadata = {
  title: "Quizzes",
};

export default function DashboardPage() {
  return (
    <FreshOnVisit>
      <DashboardClient />
    </FreshOnVisit>
  );
}
