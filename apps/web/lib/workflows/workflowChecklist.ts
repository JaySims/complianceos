import {
  executiveWorkflowDefinitions,
  type ExecutiveWorkflowId,
} from "@/lib/workflows/executiveWorkflowDefinitions";

export type WorkflowChecklist = {
  workflowId: ExecutiveWorkflowId;
  completedStepIds: string[];
  progress: number;
  completed: boolean;
};

export function deriveWorkflowChecklist(
  workflowId: string,
  input: unknown
): WorkflowChecklist | null {
  const workflow = Object.values(
    executiveWorkflowDefinitions
  ).find((item) => item.id === workflowId);

  if (!workflow || !Array.isArray(input)) {
    return null;
  }

  const allowed = new Set(
    workflow.steps.map((step) => step.id)
  );

  if (!input.every(
    (id) => typeof id === "string" && allowed.has(id)
  )) {
    return null;
  }

  const selected = new Set<unknown>(input);

  const completedStepIds = workflow.steps
    .filter((step) => selected.has(step.id))
    .map((step) => step.id);

  const count = workflow.steps.length;

  return {
    workflowId: workflow.id,
    completedStepIds,
    progress: count === 0
      ? 0
      : Math.round(completedStepIds.length / count * 100),
    completed: count > 0 &&
      completedStepIds.length === count,
  };
}

async function readResponse(
  response: Response,
  workflowId: ExecutiveWorkflowId,
  allowEmpty: boolean
): Promise<WorkflowChecklist> {
  if (response.status !== 200) {
    throw new Error("Workflow request failed.");
  }

  const body: unknown = await response.json();

  if (!body || typeof body !== "object") {
    throw new Error("Invalid workflow response.");
  }

  const result = body as Record<string, unknown>;

  if (result.success !== true) {
    throw new Error("Workflow request rejected.");
  }

  if (allowEmpty && result.progress === null) {
    const empty = deriveWorkflowChecklist(workflowId, []);

    if (empty) return empty;
  }

  const value = result.progress;

  if (!value || typeof value !== "object") {
    throw new Error("Missing workflow record.");
  }

  const record = value as Record<string, unknown>;

  const checklist = deriveWorkflowChecklist(
    workflowId,
    record.completedStepIds
  );

  if (
    !checklist ||
    record.workflowId !== workflowId ||
    record.progress !== checklist.progress ||
    record.completed !== checklist.completed
  ) {
    throw new Error("Inconsistent workflow record.");
  }

  return checklist;
}

export async function readWorkflowChecklist(
  workflowId: ExecutiveWorkflowId
): Promise<WorkflowChecklist> {
  const response = await fetch(
    `/api/workflows/${workflowId}`,
    {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
    }
  );

  return readResponse(response, workflowId, true);
}

export async function saveWorkflowChecklist(
  workflowId: ExecutiveWorkflowId,
  completedStepIds: string[]
): Promise<WorkflowChecklist> {
  const requested = deriveWorkflowChecklist(
    workflowId,
    completedStepIds
  );

  if (!requested) {
    throw new Error("Invalid workflow steps.");
  }

  const response = await fetch(
    `/api/workflows/${workflowId}`,
    {
      method: "PUT",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        completedStepIds: requested.completedStepIds,
        progress: requested.progress,
        completed: requested.completed,
      }),
    }
  );

  const confirmed = await readResponse(
    response,
    workflowId,
    false
  );

  if (
    JSON.stringify(confirmed.completedStepIds) !==
    JSON.stringify(requested.completedStepIds)
  ) {
    throw new Error("Workflow save not confirmed.");
  }

  return confirmed;
}
