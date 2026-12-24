import type { OrganizationMemberRole } from "@prisma/client";

import {
  canReadComplianceEvidence,
} from "@/lib/compliance/evidenceMutationService";

import {
  getOrganizationComplianceFrameworkPortfolio,
} from "@/lib/compliance/organizationComplianceFrameworkPortfolioService";

import {
  getCurrentAssessmentComplianceRead,
} from "@/lib/compliance/assessmentComplianceReadService";

const MAX_PREVIEW_FRAMEWORKS = 5;

type FrameworkIdentity = {
  frameworkId: string;
  frameworkName: string;
  frameworkVersion: string | null;
};

export type DashboardAssessmentPreviewEntry =
  FrameworkIdentity & (
    | {
        state: "available";
        assessmentTitle: string;
        mode: "LIVE" | "HISTORICAL";
        score: number | null;
        coveragePercentage: number | null;
      }
    | {
        state: "unavailable";
      }
  );

export type DashboardAssessmentPreview =
  | {
      state: "ready";
      total: number;
      entries: DashboardAssessmentPreviewEntry[];
    }
  | {
      state: "empty";
      total: 0;
      entries: [];
    }
  | {
      state: "restricted" | "unavailable";
      total: null;
      entries: [];
    };

function unavailable(): DashboardAssessmentPreview {
  return {
    state: "unavailable",
    total: null,
    entries: [],
  };
}

function safePercentage(value: number | null): number | null {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
      ? value
      : null;
}

export async function getDashboardAssessmentPreview(
  organizationId: string,
  role: OrganizationMemberRole,
  now: Date = new Date()
): Promise<DashboardAssessmentPreview> {
  try {
    if (!canReadComplianceEvidence(role)) {
      return {
        state: "restricted",
        total: null,
        entries: [],
      };
    }

    const portfolio =
      await getOrganizationComplianceFrameworkPortfolio(
        organizationId
      );

    if (
      !portfolio.success ||
      portfolio.organizationId !== organizationId ||
      portfolio.entries.some(
        entry => entry.organizationId !== organizationId
      )
    ) {
      return unavailable();
    }

    if (portfolio.entries.length === 0) {
      return {
        state: "empty",
        total: 0,
        entries: [],
      };
    }

    const entries = await Promise.all(
      portfolio.entries
        .slice(0, MAX_PREVIEW_FRAMEWORKS)
        .map(async (
          entry
        ): Promise<DashboardAssessmentPreviewEntry> => {
          const identity: FrameworkIdentity = {
            frameworkId: entry.framework.id,
            frameworkName: entry.framework.name,
            frameworkVersion: entry.framework.version,
          };

          const failed = {
            ...identity,
            state: "unavailable" as const,
          };

          try {
            const result =
              await getCurrentAssessmentComplianceRead(
                organizationId,
                entry.framework.id,
                now
              );

            if (
              !result.success ||
              result.assessment.organizationId !== organizationId ||
              result.assessment.frameworkId !== entry.framework.id ||
              result.assessment.id !== entry.assessmentId
            ) {
              return failed;
            }

            return {
              ...identity,
              state: "available",
              assessmentTitle: result.assessment.title,
              mode: result.mode,
              score: safePercentage(result.score),
              coveragePercentage:
                result.mode === "LIVE"
                  ? safePercentage(
                      result.applicabilityCoverage.coveragePercentage
                    )
                  : null,
            };
          } catch {
            return failed;
          }
        })
    );

    return {
      state: "ready",
      total: portfolio.entries.length,
      entries,
    };
  } catch {
    return unavailable();
  }
}
