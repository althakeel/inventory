import { saveSupplier } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    contact?: string;
    email?: string;
    phone?: string;
    address?: string;
    leadDays?: number;
    defaultPaymentTerms?: string;
    currency?: string;
  };
  return runAuthedMutation((db, user) => ({
    db: saveSupplier(db, user, {
      id: body.id,
      name: String(body.name ?? ""),
      contact: String(body.contact ?? ""),
      email: String(body.email ?? ""),
      phone: String(body.phone ?? ""),
      address: String(body.address ?? ""),
      leadDays: Number(body.leadDays ?? 7),
      defaultPaymentTerms: String(body.defaultPaymentTerms ?? "Net 30"),
      currency: String(body.currency ?? "AED"),
    }),
  }));
}
