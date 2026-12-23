"use client";


import CompliancePortfolioLink from "next/link";

import React from "react";

import type { DashboardSummary } from
  "@/lib/dashboard/dashboardSummary";

type Props = {
  summary: DashboardSummary;
};

export default function AIMorningBriefing({
  summary,
}: Props) {
  const hour = new Date().getHours();

  const greeting = hour < 12
    ? "Good morning"
    : hour < 18
      ? "Good afternoon"
      : "Good evening";

  return (
    <section className="space-y-8 rounded-[36px] bg-slate-950 p-8 text-white lg:p-10">

      <header>
        <p className="text-sm uppercase tracking-widest text-cyan-300">
          Executive briefing
        </p>

        <h1 className="mt-4 text-4xl font-black">
          {greeting}{summary.viewerName.trim()
            ? `, ${summary.viewerName}`
            : ""}
        </h1>

        <p className="mt-3 text-lg text-slate-300">
          {summary.organizationName}
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Digital Trust"
          value="Unavailable"
        />
        <Metric
          label="Executive Confidence"
          value="Unavailable"
        />
        <Metric
          label="Documents recorded"
          value={String(summary.documentsCount)}
        />
        <Metric
          label="Assessments recorded"
          value={String(summary.assessmentsCount)}
        />
      </div>

      <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
        <h2 className="text-2xl font-bold">
          Organisation task progress
        </h2>

        <p className="mt-2 text-slate-300">
          {summary.completedTasks === null
            ? "Some recorded progress requires review."
            : `${summary.completedTasks} of ${summary.totalTasks} tasks self-reported as done.`}
        </p>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {summary.workflows.map((workflow) => (
            <div
              key={workflow.workflowId}
              className="rounded-2xl border border-white/10 bg-slate-900 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-bold">
                  {workflow.title}
                </h3>

                <span className="font-bold text-cyan-300">
                  {workflow.progress === null
                    ? "Unavailable"
                    : `${workflow.progress}%`}
                </span>
              </div>

              {workflow.progress !== null && (
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-cyan-400"
                    style={{ width: `${workflow.progress}%` }}
                  />
                </div>
              )}

              <p className="mt-4 text-sm text-slate-300">
                {workflow.progress === null
                  ? "Saved progress requires review."
                  : workflow.nextTask
                    ? `Next checklist task: ${workflow.nextTask}`
                    : "All tasks self-reported as done."}
              </p>

              <a
                href={workflow.route}
                className="mt-4 inline-block font-semibold text-cyan-300"
              >
                Open checklist
              </a>
            </div>
          ))}
        </div>

        <p className="mt-6 text-sm text-slate-300">
          Checklist completion does not establish verified compliance.
        </p>
      </section>

      <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
        <h2 className="text-xl font-bold">
          Intelligence availability
        </h2>

        <p className="mt-3 text-slate-300">
          Verified compliance, trust, confidence and financial
          opportunity estimates require substantiated organisational
          evidence. These estimates are not yet available.
        </p>

        <a
          href="/dashboard/documents"
          className="mt-4 inline-block font-semibold text-cyan-300"
        >
          Open document vault
        </a>

          <div className="mt-4">
            <CompliancePortfolioLink
              href="/workspace/compliance"
              className="font-medium text-cyan-300 hover:underline"
            >
              Open compliance frameworks and assessments
            </CompliancePortfolioLink>
          </div>
      </section>

    </section>
  );
}

function Metric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <p className="text-sm text-slate-300">
        {label}
      </p>

      <p className="mt-3 text-2xl font-bold">
        {value}
      </p>
    </div>
  );
}
