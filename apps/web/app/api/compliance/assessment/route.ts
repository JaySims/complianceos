import { NextRequest } from "next/server";
import { privateJson } from "@/lib/http/privateResponse";
import { prisma } from "@/lib/prisma";

import {
  resolveOrganizationAccess,
  type OrganizationAccessFailureReason,
} from "@/lib/auth/organizationAccess";

import {
  canReadComplianceEvidence,
  canSubmitComplianceEvidence,
  canVerifyComplianceEvidence,
} from "@/lib/compliance/evidenceMutationService";

import {
  getCurrentAssessmentComplianceRead,
  type AssessmentComplianceReadFailureReason,
} from "@/lib/compliance/assessmentComplianceReadService";

function accessFailure(reason: OrganizationAccessFailureReason) {
  const unauthenticated =
    reason === "MISSING_TOKEN" ||
    reason === "INVALID_TOKEN" ||
    reason === "INVALID_IDENTITY" ||
    reason === "USER_NOT_FOUND";

  return privateJson(
    {
      success: false,
      reason,
      message: unauthenticated ? "Unauthorized" : "Organisation access denied.",
    },
    { status: unauthenticated ? 401 : 403 }
  );
}

function failureStatus(reason: AssessmentComplianceReadFailureReason): number {
  switch (reason) {
    case "CURRENT_AUTHORITY_NOT_FOUND":
    case "ASSESSMENT_NOT_FOUND":
      return 404;
    case "ASSESSMENT_ACCESS_DENIED":
      return 403;
    default:
      return 409;
  }
}

export async function GET(req: NextRequest) {
  try {
    const access = await resolveOrganizationAccess(req);

    if (!access.authorized) return accessFailure(access.reason);

    const role = access.context.membership.role;

    if (!canReadComplianceEvidence(role)) {
      return privateJson(
        { success: false, message: "Assessment access denied." },
        { status: 403 }
      );
    }

    const frameworkId = req.nextUrl.searchParams.get("frameworkId")?.trim();

    if (!frameworkId || frameworkId.length > 128) {
      return privateJson(
        { success: false, message: "A valid frameworkId is required." },
        { status: 400 }
      );
    }

    const organizationId = access.context.organization.id;

    const result = await getCurrentAssessmentComplianceRead(
      organizationId,
      frameworkId
    );

    if (!result.success) {
      return privateJson(
        {
          success: false,
          reason: result.reason,
          message: result.message,
        },
        { status: failureStatus(result.reason) }
      );
    }

    if (
      result.assessment.organizationId !== organizationId ||
      result.assessment.frameworkId !== frameworkId
    ) {
      return privateJson(
        { success: false, message: "Assessment authority could not be confirmed." },
        { status: 409 }
      );
    }

    const live = result.mode === "LIVE";

    const activeRequirements = live
      ? await prisma.complianceRequirement.findMany({
          where: { frameworkId, active: true },
          orderBy: [{ code: "asc" }, { id: "asc" }],
          select: { id: true, code: true, title: true },
        })
      : [];

    const coverage = result.applicabilityCoverage;

    const applicable = new Set(coverage?.applicableRequirementIds ?? []);
    const notApplicable = new Set(coverage?.notApplicableRequirementIds ?? []);
    const undetermined = new Set(coverage?.undeterminedRequirementIds ?? []);

    const requirements = activeRequirements.map(requirement => ({
      ...requirement,
      applicability: applicable.has(requirement.id)
        ? "APPLICABLE"
        : notApplicable.has(requirement.id)
          ? "NOT_APPLICABLE"
          : undetermined.has(requirement.id)
            ? "UNDETERMINED"
            : "UNKNOWN",
    }));

    return privateJson({
      success: true,
      mode: result.mode,
      assessment: {
        id: result.assessment.id,
        frameworkId: result.assessment.frameworkId,
        title: result.assessment.title,
        status: result.assessment.status,
      },
      score: result.score,
      scoreSource: result.scoreSource,
      applicabilityCoverage: result.applicabilityCoverage,
      coverageSource: result.coverageSource,
      requirements,
      evidencePermissions: {
        canSubmit: live && canSubmitComplianceEvidence(role),
        canReview: live && canVerifyComplianceEvidence(role),
      },
    });
  } catch {
    return privateJson(
      { success: false, message: "Unable to load the authorised assessment." },
      { status: 500 }
    );
  }
}
