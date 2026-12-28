"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";

import FrameworkEstablishment from "@/components/compliance/FrameworkEstablishment";
import EvidenceWorkspace, {
  type EvidenceRequirement,
} from "@/components/compliance/EvidenceWorkspace";
import ExecutiveWorkflowPage from "@/components/workflows/ExecutiveWorkflowPage";

type FrameworkPortfolioEntry = {
  authorityId: string;
  organizationId: string;
  framework: {
    id: string;
    name: string;
    version: string | null;
    description: string | null;
  };
  assessmentId: string;
};

type FrameworkPortfolioResponse = {
  success: true;
  organizationId: string;
  entries: FrameworkPortfolioEntry[];
};

type ApplicabilityCoverage = {
  applicableRequirementIds: string[];
  notApplicableRequirementIds: string[];
  undeterminedRequirementIds: string[];
  applicableCount: number;
  notApplicableCount: number;
  undeterminedCount: number;
  resolvedCount: number;
  totalDeterminationCount: number;
  coverageRatio: number | null;
  coveragePercentage: number | null;
  fullyResolved: boolean;
};

type AssessmentComplianceRead = {
  success: true;
  mode: "LIVE" | "HISTORICAL";
  assessment: {
    id: string;
    frameworkId: string;
    title: string;
    status: string;
  };
  score: number | null;
  scoreSource: "LIVE_CALCULATION" | "PERSISTED_HISTORICAL";
  applicabilityCoverage: ApplicabilityCoverage | null;
  coverageSource: "LIVE_CALCULATION" | "HISTORICAL_UNAVAILABLE";
  requirements: EvidenceRequirement[];
  evidencePermissions: {
    canSubmit: boolean;
    canReview: boolean;
  };
};

export default function ComplianceWorkspace() {
  const [portfolio, setPortfolio] =
    useState<FrameworkPortfolioEntry[]>([]);

  const [portfolioRefreshKey, setPortfolioRefreshKey] =
    useState(0);

  const [portfolioLoading, setPortfolioLoading] =
    useState(true);

  const [portfolioError, setPortfolioError] =
    useState<string | null>(null);

  const [selectedFrameworkId, setSelectedFrameworkId] =
    useState<string | null>(null);

  const [assessmentRead, setAssessmentRead] =
    useState<AssessmentComplianceRead | null>(null);

  const [assessmentLoading, setAssessmentLoading] =
    useState(false);

  const [assessmentError, setAssessmentError] =
    useState<string | null>(null);

  const [assessmentRefreshKey, setAssessmentRefreshKey] = useState(0);
  const [evidenceNotice, setEvidenceNotice] = useState<string | null>(null);

  const selectedPortfolioEntry =
    selectedFrameworkId
      ? portfolio.find(
          (entry) =>
            entry.framework.id === selectedFrameworkId
        ) ?? null
      : null;

  useEffect(() => {
    let cancelled = false;

    async function loadPortfolio() {
      setPortfolioLoading(true);
      setPortfolioError(null);

      try {
        const response =
          await fetch("/api/compliance/frameworks");

        const result =
          (await response.json()) as
            | FrameworkPortfolioResponse
            | {
                success: false;
                message?: string;
              };

        if (
          !response.ok ||
          !result.success ||
          !("entries" in result) ||
          !Array.isArray(result.entries)
        ) {
          throw new Error(
            !result.success && result.message
              ? result.message
              : "Unable to load compliance frameworks."
          );
        }

        if (!cancelled) {
          setPortfolio(result.entries);
        }
      } catch (error) {
        if (!cancelled) {
          setPortfolio([]);
          setPortfolioError(
            error instanceof Error
              ? error.message
              : "Unable to load compliance frameworks."
          );
        }
      } finally {
        if (!cancelled) {
          setPortfolioLoading(false);
        }
      }
    }

    void loadPortfolio();

    return () => {
      cancelled = true;
    };
  }, [portfolioRefreshKey]);

  useEffect(() => {
    let cancelled = false;

    if (!selectedPortfolioEntry) {
      setAssessmentRead(null);
      setAssessmentError(null);
      setAssessmentLoading(false);

      return () => {
        cancelled = true;
      };
    }

    const frameworkId =
      selectedPortfolioEntry.framework.id;

    const assessmentId =
      selectedPortfolioEntry.assessmentId;

    async function loadAssessment() {
      setAssessmentRead(null);
      setAssessmentError(null);
      setAssessmentLoading(true);

      try {
        const response =
          await fetch(
            `/api/compliance/assessment?frameworkId=${encodeURIComponent(
              frameworkId
            )}`
          );

        const result =
          (await response.json()) as
            | AssessmentComplianceRead
            | {
                success: false;
                message?: string;
              };

        if (
          !response.ok ||
          !result.success ||
          !("assessment" in result)
        ) {
          throw new Error(
            !result.success && result.message
              ? result.message
              : "Unable to load compliance assessment."
          );
        }

        if (
          result.assessment.frameworkId !==
            frameworkId ||
          result.assessment.id !== assessmentId ||
          !Array.isArray(result.requirements) ||
          typeof result.evidencePermissions?.canSubmit !== "boolean" ||
          typeof result.evidencePermissions?.canReview !== "boolean"
        ) {
          throw new Error(
            "Authoritative assessment changed. Refresh compliance frameworks."
          );
        }

        if (!cancelled) {
          setAssessmentRead(result);
        }
      } catch (error) {
        if (!cancelled) {
          setAssessmentRead(null);
          setAssessmentError(
            error instanceof Error
              ? error.message
              : "Unable to load compliance assessment."
          );
        }
      } finally {
        if (!cancelled) {
          setAssessmentLoading(false);
        }
      }
    }

    void loadAssessment();

    return () => {
      cancelled = true;
    };
  }, [selectedPortfolioEntry, assessmentRefreshKey]);


  return (
    <main className="spatial-operation op-compliance">
      <header className="op-heading">
        <span className="op-heading-icon"><ShieldCheck aria-hidden="true" /></span>
        <div>
          <h1>Compliance &amp; evidence</h1>
          <p><strong>Turn complexity into clarity.</strong>{" "}Review established frameworks, assessment results and supporting evidence.</p>
        </div>
      </header>
      <div className="op-compliance-grid">
        <section className="op-panel">
          <div className="op-panel-heading">
            <h2 className="op-panel-title">
              Authoritative compliance portfolio
            </h2>

            <p className="op-description">
              Select a framework currently established for this organisation.
            </p>
          </div>

          {portfolioLoading ? (
            <p role="status" className="op-state-inline">
              Loading compliance frameworks...
            </p>
          ) : portfolioError ? (
            <p role="alert" className="op-notice op-notice-error">
              {portfolioError}
            </p>
          ) : portfolio.length === 0 ? (
            <p className="op-state-inline">
              No authoritative compliance frameworks are currently established.
            </p>
          ) : (
            <div className="op-framework-list">
              {portfolio.map((entry) => {
                const selected =
                  selectedFrameworkId === entry.framework.id;

                return (
                  <button
                    key={entry.authorityId}
                    type="button"
                    onClick={() => {
                      setEvidenceNotice(null);
                      setSelectedFrameworkId(entry.framework.id);
                    }}
                    aria-pressed={selected}
                    className="op-selector"
                  >
                    <span className="block font-semibold">
                      {entry.framework.name}
                    </span>

                    {entry.framework.version && (
                      <span
                        className="op-selector-detail"
                      >
                        Version {entry.framework.version}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <FrameworkEstablishment
          establishedFrameworkIds={portfolio.map(
            (entry) => entry.framework.id
          )}
          onEstablished={() => {
            setPortfolioRefreshKey(
              (current) => current + 1
            );
          }}
        />
      </div>

      <section className="op-panel">
        <div className="op-panel-heading">
          <h2 className="op-panel-title">
            Authoritative assessment
          </h2>
        </div>

        {!selectedPortfolioEntry ? (
          <p className="op-state-inline">
            Select an authoritative compliance framework to view its assessment.
          </p>
        ) : assessmentLoading ? (
          <p role="status" className="op-state-inline">
            Loading authoritative assessment...
          </p>
        ) : assessmentError ? (
          <p role="alert" className="op-notice op-notice-error">
            {assessmentError}
          </p>
        ) : assessmentRead &&
          assessmentRead.assessment.id === selectedPortfolioEntry.assessmentId &&
          assessmentRead.assessment.frameworkId === selectedPortfolioEntry.framework.id ? (
          <div className="space-y-6">
            <div>
              <p className="font-semibold text-slate-900">
                {assessmentRead.assessment.title}
              </p>

              <p className="mt-1 text-sm text-slate-500">
                {assessmentRead.mode === "LIVE"
                  ? "Current assessment"
                  : "Completed historical assessment"}
              </p>
            </div>

            <div className="op-assessment-metrics">
              <div className="op-metric">
                <p className="op-description">
                  Compliance Score
                </p>

                <p className="op-metric-value">
                  {assessmentRead.score === null
                    ? "Unavailable"
                    : `${assessmentRead.score}%`}
                </p>

                <p className="op-description">
                  {assessmentRead.scoreSource === "LIVE_CALCULATION"
                    ? "Calculated from the current authoritative assessment."
                    : "Persisted historical score."}
                </p>
              </div>

              <div className="op-metric">
                <p className="op-description">
                  Applicability Coverage
                </p>

                <p className="op-metric-value">
                  {assessmentRead.coverageSource ===
                  "HISTORICAL_UNAVAILABLE"
                    ? "Unavailable"
                    : assessmentRead.applicabilityCoverage
                        ?.coveragePercentage === null ||
                      assessmentRead.applicabilityCoverage
                        ?.coveragePercentage === undefined
                      ? "Unavailable"
                      : `${assessmentRead.applicabilityCoverage.coveragePercentage}%`}
                </p>

                <p className="op-description">
                  {assessmentRead.coverageSource ===
                  "HISTORICAL_UNAVAILABLE"
                    ? "Applicability coverage is unavailable historically."
                    : "Current applicability determination coverage."}
                </p>
              </div>
            </div>
            <p className="op-boundary">
              Results apply to this assessment, not organisation-wide regulatory compliance.
            </p>
          </div>
        ) : (
          <p className="op-state-inline">
            No authoritative assessment data is available.
          </p>
        )}
      </section>

      {evidenceNotice && (
        <p role="status" className="op-notice">
          {evidenceNotice}
        </p>
      )}

      {selectedPortfolioEntry &&
        assessmentRead &&
        assessmentRead.assessment.id === selectedPortfolioEntry.assessmentId &&
        assessmentRead.assessment.frameworkId === selectedPortfolioEntry.framework.id && (
          <EvidenceWorkspace
            key={assessmentRead.assessment.id}
            assessmentId={assessmentRead.assessment.id}
            historical={assessmentRead.mode === "HISTORICAL"}
            requirements={assessmentRead.requirements}
            permissions={assessmentRead.evidencePermissions}
            onChanged={message => {
              setEvidenceNotice(message);
              setAssessmentRefreshKey(value => value + 1);
            }}
          />
        )}

      <ExecutiveWorkflowPage workflowId="compliance" />
    </main>
  );
}
