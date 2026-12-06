import { applyDefaultThreshold } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST() {
  return runAuthedMutation((db, user) => ({
    db: applyDefaultThreshold(db, user),
  }));
}
