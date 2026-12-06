import { SalesOrderDetailScreen } from "@/components/screens/sales-orders-screen";

export const metadata = { title: "Sales Order" };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SalesOrderDetailScreen id={id} />;
}
