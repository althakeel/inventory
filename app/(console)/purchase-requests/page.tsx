import { Suspense } from "react";
import { RequestsScreen } from "@/components/screens/requests-screen";
import { Splash } from "@/components/ui";

export const metadata = { title: "Purchase requests" };

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <RequestsScreen />
    </Suspense>
  );
}
