import { FreshOnVisit } from "@/components/FreshOnVisit";
import { HostClient } from "@/features/session/host/HostClient";

export default function HostPage() {
  return (
    <FreshOnVisit>
      <HostClient />
    </FreshOnVisit>
  );
}
