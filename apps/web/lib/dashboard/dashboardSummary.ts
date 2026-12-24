import {
  executiveWorkflowDefinitions,
} from "@/lib/workflows/executiveWorkflowDefinitions";

import {
  deriveWorkflowChecklist,
} from "@/lib/workflows/workflowChecklist";

import type { DashboardAssessmentPreview } from
  "@/lib/dashboard/dashboardAssessmentPreview";

type WorkflowRecord = {
  workflowId: string;
  completedStepIds: string[];
  progress: number;
  completed: boolean;
};

type SummaryInput = {
  viewerName: string;
  organizationName: string;
  documentsCount: number;
  assessmentsCount: number;
  records: WorkflowRecord[];
  assessmentPreview?: DashboardAssessmentPreview;
};

export function buildDashboardSummary(input: SummaryInput) {
  const assessmentPreview: DashboardAssessmentPreview =
    input.assessmentPreview ?? {
      state: "unavailable",
      total: null,
      entries: [],
    };
  const workflows = Object.values(
    executiveWorkflowDefinitions
  ).map((workflow) => {
    const record = input.records.find(
      (item) => item.workflowId === workflow.id
    );

    const derived = deriveWorkflowChecklist(
      workflow.id,
      record ? record.completedStepIds : []
    );

    const valid = derived !== null && (
      !record ||
      (
        record.progress === derived.progress &&
        record.completed === derived.completed
      )
    );

    const completedIds =
      valid && derived
        ? derived.completedStepIds
        : null;

    const next = completedIds
      ? workflow.steps.find(
          (step) => !completedIds.includes(step.id)
        )
      : undefined;

    return {
      workflowId: workflow.id,
      title: workflow.title,
      route: workflow.route,
      totalSteps: workflow.steps.length,
      completedSteps: completedIds?.length ?? null,
      progress: valid && derived
        ? derived.progress
        : null,
      nextTask: next?.title ?? null,
    };
  });

  const totalTasks = workflows.reduce(
    (sum, workflow) => sum + workflow.totalSteps,
    0
  );

  const completedTasks = workflows.some(
    (workflow) => workflow.completedSteps === null
  )
    ? null
    : workflows.reduce(
        (sum, workflow) =>
          sum + (workflow.completedSteps ?? 0),
        0
      );

  return {
    viewerName: input.viewerName,
    organizationName: input.organizationName,
    documentsCount: input.documentsCount,
    assessmentsCount: input.assessmentsCount,
    assessmentPreview,
    workflows,
    totalTasks,
    completedTasks,
  };
}

export type DashboardSummary = ReturnType<
  typeof buildDashboardSummary
>;
