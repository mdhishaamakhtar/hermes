import type { Metadata } from "next";
import { FreshOnVisit } from "@/components/FreshOnVisit";
import { EventClient } from "@/features/events/EventClient";

export const metadata: Metadata = {
  title: "Event",
};

export default function EventPage() {
  return (
    <FreshOnVisit>
      <EventClient />
    </FreshOnVisit>
  );
}
