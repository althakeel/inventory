import { updateSettings } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    warehouseName?: string;
    defaultThreshold?: number;
    emailCc?: string[];
    whatsappEnabled?: boolean;
    supplierNotifications?: boolean;
    escalationHours?: number;
  };
  return runAuthedMutation((db, user) => ({
    db: updateSettings(db, user, {
      warehouseName: String(body.warehouseName ?? ""),
      defaultThreshold: Number(body.defaultThreshold ?? 20),
      emailCc: Array.isArray(body.emailCc) ? body.emailCc : undefined,
      whatsappEnabled: body.whatsappEnabled,
      supplierNotifications: body.supplierNotifications,
      escalationHours: body.escalationHours !== undefined ? Number(body.escalationHours) : undefined,
    }),
  }));
}
