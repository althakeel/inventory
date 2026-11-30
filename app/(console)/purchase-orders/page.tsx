import { Suspense } from "react";
import { OrdersScreen } from "@/components/screens/orders-screen";
import { Splash } from "@/components/ui";

export const metadata = { title: "Purchase orders" };

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <OrdersScreen />
    </Suspense>
  );
}
