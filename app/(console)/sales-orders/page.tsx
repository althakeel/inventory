import { Suspense } from "react";
import { Splash } from "@/components/ui";
import { SalesOrdersScreen } from "@/components/screens/sales-orders-screen";

export const metadata = { title: "Sales Orders" };

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <SalesOrdersScreen />
    </Suspense>
  );
}
