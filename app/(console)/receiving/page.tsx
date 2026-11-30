import { Suspense } from "react";
import { ReceivingScreen } from "@/components/screens/receiving-screen";
import { Splash } from "@/components/ui";

export const metadata = { title: "Receiving" };

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <ReceivingScreen />
    </Suspense>
  );
}
