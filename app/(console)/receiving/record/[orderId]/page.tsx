import { RecordScreen } from "@/components/screens/receiving-screen";

export const metadata = { title: "Record delivery" };

export default async function Page({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <RecordScreen orderId={orderId} />;
}
