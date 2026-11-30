import { Suspense } from "react";
import { Splash } from "@/components/ui";
import { DashboardScreen } from "@/components/screens/dashboard-screen";

export const metadata = { title: "Dashboard" };

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <DashboardScreen />
    </Suspense>
  );
}
