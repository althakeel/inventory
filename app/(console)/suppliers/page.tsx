import { Suspense } from "react";
import { SuppliersScreen } from "@/components/screens/suppliers-screen";
import { Splash } from "@/components/ui";

export const metadata = { title: "Suppliers" };

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <SuppliersScreen />
    </Suspense>
  );
}
