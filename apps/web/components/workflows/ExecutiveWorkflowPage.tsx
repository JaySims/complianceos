"use client";

import {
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

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 lg:px-10">
      <div className="mx-auto max-w-6xl">

        <Link
          href="/workspace"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Executive Workspace
        </Link>

        {error && (
          <section
            role="alert"
            className="mt-8 rounded-3xl border border-amber-200 bg-amber-50 p-6 text-amber-900"
          >
            {error}
          </section>
        )}

        {!current && !error && (
          <p role="status" className="mt-8 text-slate-700">
            Loading saved checklist...
          </p>
        )}

        {current && (
          <>
            {current.completed && (
              <section className="mt-8 rounded-3xl border border-emerald-200 bg-emerald-50 p-6">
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

            <div className="mt-8">
              <ExecutiveWorkflowRenderer
                workflow={workflow}
                completedStepIds={current.completedStepIds}
                onContinue={handleContinue}
                saving={saving}
              />
            </div>

            <Link
              href="/dashboard/documents"
              className="mt-6 inline-block font-semibold text-blue-700"
            >
              Open document vault
            </Link>
          </>
        )}

      </div>
    </main>
  );
}
