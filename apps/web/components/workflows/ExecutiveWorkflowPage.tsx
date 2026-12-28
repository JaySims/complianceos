"use client";

import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

import ExecutiveWorkflowRenderer from
  "@/components/workflows/ExecutiveWorkflowRenderer";

import {
  getExecutiveWorkflow,
  type ExecutiveWorkflowId,
} from "@/lib/workflows/executiveWorkflowDefinitions";

import {
  readWorkflowChecklist,
  saveWorkflowChecklist,
  type WorkflowChecklist,
} from "@/lib/workflows/workflowChecklist";

type Props = {
  workflowId: ExecutiveWorkflowId;
};

export default function ExecutiveWorkflowPage({
  workflowId,
}: Props) {
  const workflow = getExecutiveWorkflow(workflowId);

  const [checklist, setChecklist] =
    useState<WorkflowChecklist | null>(null);

  const [saving, setSaving] = useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const savingRef = useRef(false);

  const current =
    checklist?.workflowId === workflowId
      ? checklist
      : null;

  useEffect(() => {
    let cancelled = false;

    void readWorkflowChecklist(workflowId)
      .then((result) => {
        if (!cancelled) {
          setChecklist(result);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setChecklist(null);
          setError(
            "Unable to confirm saved checklist progress. Refresh to try again."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [workflowId]);

  async function handleContinue(stepId: string) {
    if (
      !current ||
      savingRef.current ||
      current.completedStepIds.includes(stepId) ||
      !workflow.steps.some((step) => step.id === stepId)
    ) {
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);

    try {
      const confirmed = await saveWorkflowChecklist(
        workflowId,
        [...current.completedStepIds, stepId]
      );

      setChecklist(confirmed);
    } catch {
      setChecklist(null);
      setError(
        "The server save could not be confirmed. Refresh before continuing."
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const Container = workflowId === "compliance" ? "section" : "main";

  return (
    <Container className="spatial-operation op-workflow-page" data-workflow={workflowId}>
      <div className="op-workflow-page-body">

        {workflowId !== "compliance" && (
          <Link
            href="/dashboard"
            prefetch={false}
            className="op-link op-back"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Back to executive overview
          </Link>
        )}

        {error && (
          <section
            role="alert"
            className="op-notice op-notice-warning"
          >
            {error}
          </section>
        )}

        {!current && !error && (
          <p role="status" className="op-state">
            Loading saved checklist...
          </p>
        )}

        {current && (
          <>
            {current.completed && (
              <section className="op-notice op-notice-success">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                  <h2 className="font-bold text-emerald-900">
                    Checklist complete
                  </h2>
                </div>

                <p className="mt-3 text-slate-700">
                  All tasks have been self-reported as completed.
                  This does not establish verified compliance.
                </p>
              </section>
            )}

            <div className="op-workflow-content">
              <ExecutiveWorkflowRenderer
                workflow={workflow}
                completedStepIds={current.completedStepIds}
                onContinue={handleContinue}
                saving={saving}
              />
            </div>

            <Link
              href="/dashboard/documents"
              prefetch={false}
              className="op-link op-vault-link"
            >
              Open document vault
            </Link>
          </>
        )}

      </div>
    </Container>
  );
}
