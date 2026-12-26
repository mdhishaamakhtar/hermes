import { FreshOnVisit } from "@/components/FreshOnVisit";
import { ScreenClient } from "@/features/session/screen/ScreenClient";

export default function ScreenPage() {
  return (
    <FreshOnVisit>
      <ScreenClient />
    </FreshOnVisit>
  );
}
