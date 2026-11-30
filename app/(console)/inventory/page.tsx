import { Suspense } from "react";
import { InventoryScreen } from "@/components/screens/inventory-screen";
import { Splash } from "@/components/ui";

export const metadata = { title: "Inventory" };

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <InventoryScreen />
    </Suspense>
  );
}
