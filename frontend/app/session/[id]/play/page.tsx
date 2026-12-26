import { FreshOnVisit } from "@/components/FreshOnVisit";
import { PlayClient } from "@/features/session/play/PlayClient";

export default function PlayPage() {
  return (
    <FreshOnVisit>
      <PlayClient />
    </FreshOnVisit>
  );
}
