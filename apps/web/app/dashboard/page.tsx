"use client";

import React, { useEffect, useState } from "react";

import AIMorningBriefing from
  "@/components/morning/AIMorningBriefing";

import type { DashboardSummary } from
  "@/lib/dashboard/dashboardSummary";

export default function DashboardPage() {
  const [summary, setSummary] =
    useState<DashboardSummary | null>(null);

  const [error, setError] =
    useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      try {
        const response = await fetch("/api/dashboard", {
          credentials: "same-origin",
          cache: "no-store",
          redirect: "error",
        });

        const result = await response.json();

        if (
          !response.ok ||
          result.success !== true ||
          !result.summary
        ) {
          throw new Error("Dashboard unavailable.");
        }

        if (!cancelled) {
          setSummary(result.summary);
        }
      } catch {
        if (!cancelled) {
          setError(
            "Unable to load organisation data. Refresh to try again."
          );
        }
      }
    }

    void loadDashboard();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="spatial-dashboard-page">
      {error ? (
        <p role="alert" className="spatial-dashboard-state">
          {error}
        </p>
      ) : summary ? (
        <AIMorningBriefing summary={summary} />
      ) : (
        <p role="status" className="spatial-dashboard-state">
          Loading organisation data...
        </p>
      )}
    </main>
  );
}
