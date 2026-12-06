import { runAuthedMutation } from "@/lib/server/route-helper";
import { updateWorkflowSteps } from "@/lib/server/workflow-engine";
import type { WorkflowStep } from "@/lib/types";

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { steps?: WorkflowStep[] };
  return runAuthedMutation((db, user) => ({
    db: updateWorkflowSteps(db, user, Array.isArray(body.steps) ? body.steps : []),
  }));
}
