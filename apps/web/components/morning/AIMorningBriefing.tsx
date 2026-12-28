"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ChevronRight,
  ClipboardCheck,
  FileText,
  ShieldCheck,
} from "lucide-react";
import type { DashboardSummary } from "@/lib/dashboard/dashboardSummary";
import {
  getBrowserGreeting,
  getServerGreeting,
  subscribeWorkspaceGreeting,
} from "@/lib/workspace/workspaceGreeting";

type Props = {
  summary: DashboardSummary;
};

// Presentation only. The API continues to own the counts, derived checklist
// progress, assessment authority and permissions.
export default function AIMorningBriefing({ summary }: Props) {
  const greeting = useSyncExternalStore(
    subscribeWorkspaceGreeting,
    getBrowserGreeting,
    getServerGreeting
  );

  // Follow the existing workflow order, not a fabricated risk ranking.
  const nextWorkflow = summary.workflows.find(
    (workflow) => workflow.progress !== null && workflow.nextTask !== null
  );

  return (
    <section className="spatial-executive">
      <header className="spatial-executive-heading">
        <h1>
          {greeting}{summary.viewerName.trim() ? `, ${summary.viewerName}` : ""}
        </h1>
        <p>{summary.organizationName}</p>
        <p className="spatial-brand-message">
          <strong>See further. Decide with confidence.</strong>{" "}
          Understand your organisation&apos;s evidence, progress and priorities.
        </p>
      </header>

      <div className="spatial-executive-grid">
        <section className="spatial-panel spatial-landscape" aria-labelledby="evidence-landscape-title">
          <h2 id="evidence-landscape-title">Evidence landscape</h2>

          <div className="spatial-landscape-body">
            <div className="spatial-landscape-scene" aria-hidden="true" />
            <div className="spatial-landscape-left">
              <Metric label="Documents recorded" value={String(summary.documentsCount)} />
              <Metric
                label="Self-reported tasks"
                value={summary.completedTasks === null
                  ? "Unavailable"
                  : `${summary.completedTasks} of ${summary.totalTasks}`}
              />
            </div>
            <div className="spatial-landscape-right">
              <Metric label="Assessments recorded" value={String(summary.assessmentsCount)} />
            </div>
          </div>

          <div className="spatial-intelligence-strip">
            <div><span>Digital Trust</span><strong>Unavailable</strong></div>
            <div><span>Executive Confidence</span><strong>Unavailable</strong></div>
          </div>
          <p className="spatial-landscape-note">
            Organisation-wide compliance and financial opportunity estimates are unavailable without substantiated organisational evidence.
          </p>
        </section>

        <section className="spatial-panel spatial-next-actions" aria-labelledby="next-actions-title">
          <h2 id="next-actions-title">Next actions</h2>
          <div className="spatial-action-list">
            <Link className="spatial-action" href="/dashboard/documents" prefetch={false}>
              <FileText aria-hidden="true" size={25} strokeWidth={1.6} />
              <span>
                <strong>Open document vault</strong>
                <small>{summary.documentsCount === 0
                  ? "No documents recorded yet"
                  : "View recorded documents"}</small>
              </span>
              <ChevronRight aria-hidden="true" size={18} />
            </Link>

            {nextWorkflow ? (
              <Link className="spatial-action" href={nextWorkflow.route} prefetch={false}>
                <ClipboardCheck aria-hidden="true" size={25} strokeWidth={1.6} />
                <span>
                  <strong>Review {nextWorkflow.title}</strong>
                  <small>{nextWorkflow.nextTask}</small>
                </span>
                <ChevronRight aria-hidden="true" size={18} />
              </Link>
            ) : (
              <a className="spatial-action" href="#executive-task-progress">
                <ClipboardCheck aria-hidden="true" size={25} strokeWidth={1.6} />
                <span>
                  <strong>Review workflow progress</strong>
                  <small>{summary.completedTasks === null
                    ? "Some saved progress requires review"
                    : "View self-reported checklist progress"}</small>
                </span>
                <ChevronRight aria-hidden="true" size={18} />
              </a>
            )}

            <Link className="spatial-action" href="/workspace/compliance" prefetch={false}>
              <ShieldCheck aria-hidden="true" size={25} strokeWidth={1.6} />
              <span>
                <strong>View compliance frameworks</strong>
                <small>Review available frameworks and assessments</small>
              </span>
              <ChevronRight aria-hidden="true" size={18} />
            </Link>
          </div>
        </section>
      </div>

      <section className="spatial-panel spatial-task-panel" id="executive-task-progress" aria-labelledby="executive-task-title">
        <div className="spatial-section-heading">
          <h2 id="executive-task-title">Organisation task progress</h2>
          <p>{summary.completedTasks === null
            ? "Some recorded progress requires review."
            : `${summary.completedTasks} of ${summary.totalTasks} tasks self-reported as done.`}</p>
        </div>
        <div className="spatial-task-grid">
          {summary.workflows.map((workflow) => (
            <article key={workflow.workflowId} className="spatial-task">
              <div className="spatial-task-heading">
                <h3>{workflow.title}</h3>
                <strong>{workflow.progress === null ? "Unavailable" : `${workflow.progress}%`}</strong>
              </div>
              {workflow.progress !== null && (
                <progress
                  className="spatial-task-progress"
                  value={workflow.progress}
                  max={100}
                  aria-label={`${workflow.title} self-reported task progress`}
                />
              )}
              <p>{workflow.progress === null
                ? "Saved progress requires review."
                : workflow.nextTask
                  ? `Next checklist task: ${workflow.nextTask}`
                  : "All tasks self-reported as done."}</p>
              <Link href={workflow.route} prefetch={false} className="spatial-executive-link">
                Open checklist <ArrowUpRight aria-hidden="true" size={15} />
              </Link>
            </article>
          ))}
        </div>
        <p className="spatial-boundary-note">
          Checklist completion does not establish verified compliance.
        </p>
      </section>

      <AssessmentPreview preview={summary.assessmentPreview} />
    </section>
  );
}

function AssessmentPreview({ preview }: { preview: DashboardSummary["assessmentPreview"] }) {
  return (
    <section className="spatial-panel spatial-assessment-panel" aria-labelledby="executive-assessment-title">
      <h2 id="executive-assessment-title">Authoritative framework assessments</h2>

      {preview.state === "restricted" && (
        <p className="spatial-assessment-state">Assessment results are unavailable to your current role.</p>
      )}
      {preview.state === "unavailable" && (
        <p className="spatial-assessment-state">Authoritative assessment results could not be retrieved.</p>
      )}
      {preview.state === "empty" && (
        <p className="spatial-assessment-state">No authoritative framework assessments are established.</p>
      )}

      {preview.state === "ready" && (
        <>
          <p className="spatial-assessment-state">
            Showing {preview.entries.length} of {preview.total}{" "}established framework assessments.
          </p>
          <div className="spatial-assessment-grid">
            {preview.entries.map((entry) => (
              <article key={entry.frameworkId} className="spatial-assessment-entry">
                <h3>{entry.frameworkName}</h3>
                {entry.frameworkVersion && (
                  <p>Version {entry.frameworkVersion}</p>
                )}

                {entry.state === "unavailable" ? (
                  <p>Assessment result unavailable.</p>
                ) : (
                  <>
                    <p>{entry.assessmentTitle}</p>
                    <p className="spatial-assessment-mode">
                      {entry.mode === "LIVE" ? "Live assessment" : "Historical assessment snapshot"}
                    </p>
                    <div className="spatial-assessment-metrics">
                      <Metric
                        label="Assessment compliance score"
                        value={entry.score === null ? "Unavailable" : `${entry.score}%`}
                      />
                      <Metric
                        label="Applicability coverage"
                        value={entry.coveragePercentage === null ? "Unavailable" : `${entry.coveragePercentage}%`}
                      />
                    </div>
                  </>
                )}
              </article>
            ))}
          </div>
        </>
      )}

      <p className="spatial-boundary-note">
        These results apply only to their respective assessments.
        They do not establish organisation-wide regulatory compliance.
      </p>
      <Link href="/workspace/compliance" prefetch={false} className="spatial-executive-link">
        Open compliance assessments <ArrowUpRight aria-hidden="true" size={15} />
      </Link>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="spatial-executive-metric">
      <p>{label}</p>
      <strong className={value === "Unavailable" ? "spatial-metric-unavailable" : undefined}>{value}</strong>
    </div>
  );
}
