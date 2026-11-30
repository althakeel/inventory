import { Suspense } from "react";
import { OrderCreateScreen } from "@/components/screens/orders-screen";
import { Splash } from "@/components/ui";

export const metadata = { title: "New purchase order" };

export default function Page({ searchParams }: { searchParams: Promise<{ request?: string }> }) {
  return (
    <Suspense fallback={<Splash />}>
      <Create searchParams={searchParams} />
    </Suspense>
  );
}

async function Create({ searchParams }: { searchParams: Promise<{ request?: string }> }) {
  const params = await searchParams;
  return <OrderCreateScreen requestId={params.request} />;
}
