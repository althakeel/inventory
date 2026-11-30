import { RequestScreen } from "@/components/screens/request-screen";

export const metadata = { title: "Request" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RequestScreen id={id} />;
}
