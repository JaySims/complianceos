"use client";

import React from "react";

import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Circle,
  ShieldCheck,
  Building2,
  Wallet,
  Briefcase,
} from "lucide-react";

import type {
  ExecutiveWorkflow,
} from "@/lib/workflows/executiveWorkflowDefinitions";

type Props = {
  workflow: ExecutiveWorkflow;
  completedStepIds?: string[];
  onContinue?: (stepId: string) => void;
  saving?: boolean;
};

export default function ExecutiveWorkflowRenderer({
  workflow,
  completedStepIds = [],
  onContinue,
  saving = false,
}: Props) {
  const completedCount =
    workflow.steps.filter((step) =>
      completedStepIds.includes(step.id)
    ).length;

  const progress =
    workflow.steps.length === 0
      ? 0
      : Math.round(
          (completedCount /
            workflow.steps.length) *
            100
        );

  const WorkflowIcon = {
    governance: Building2,
    compliance: ShieldCheck,
    funding: Wallet,
    procurement: Briefcase,
  }[workflow.id];
  const Heading = workflow.id === "compliance" ? "h2" : "h1";
  const brandMessage = {
    governance: "Strong businesses are built on strong foundations.",
    compliance: null, // The compliance workspace already introduces this module.
    funding: "Prepare today. Grow tomorrow.",
    procurement: "Be ready when opportunity arrives.",
  }[workflow.id];

  return (
    <div className="op-workflow">
      <section className="op-workflow-hero">
        <div className="op-workflow-intro">
          <span className="op-workflow-icon">
            <WorkflowIcon aria-hidden="true" />
          </span>
          <div>
            <Heading>{workflow.title}</Heading>
            <p>
              {brandMessage && <><strong>{brandMessage}</strong>{" "}</>}
              {workflow.id === "governance"
                ? "Review organisational governance tasks and supporting records."
                : workflow.id === "compliance"
                  ? "Track internal compliance review tasks."
                  : workflow.subtitle}
            </p>
          </div>
        </div>
        <div className="op-workflow-stats">
          <div>
            <span>Self-reported tasks</span>
            <strong>{completedCount} of {workflow.steps.length}</strong>
          </div>
          <div>
            <span>Estimated duration</span>
            <strong>{workflow.estimatedCompletion}</strong>
          </div>
        </div>
        <div className="op-workflow-progress">
          <div className="op-progress-label">
            <span>Task progress</span>
            <strong>{progress}%</strong>
          </div>
          <progress aria-label="Self-reported task progress" max={100} value={progress} />
        </div>
        <p className="op-workflow-boundary">
          Self-reported tasks are not verified compliance and do not establish a Digital Trust increase.
        </p>
      </section>

      <section className="op-panel op-workflow-checklist">
        <h2 className="op-panel-title">Task checklist</h2>
        <div className="op-workflow-steps">
          {workflow.steps.map((step, index) => {
            const completed = completedStepIds.includes(step.id);

            return (
              <article key={step.id} className="op-step" data-completed={completed}>
                <div className="op-step-marker" aria-hidden="true">
                  {completed ? <CheckCircle2 /> : <Circle />}
                </div>
                <div className="op-step-body">
                  <div className="op-step-meta">
                    <span>Step {index + 1}</span>
                    {completed && <span className="op-self-reported">Self-reported</span>}
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                  <p className="op-step-time">
                    <Clock3 aria-hidden="true" size={15} />
                    Approximately {step.estimatedMinutes} minutes
                  </p>
                </div>
                <button
                  type="button"
                  disabled={completed || saving}
                  onClick={() => onContinue?.(step.id)}
                  className={completed ? "op-button op-step-done" : "op-button op-primary"}
                >
                  {completed ? (
                    <>
                      <CheckCircle2 aria-hidden="true" size={16} />
                      Self-reported
                    </>
                  ) : (
                    <>
                      Mark done
                      <ArrowRight aria-hidden="true" size={16} />
                    </>
                  )}
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
