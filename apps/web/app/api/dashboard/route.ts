import type { NextRequest } from "next/server";

import { prisma } from "@/lib/prisma";
import { privateJson } from "@/lib/http/privateResponse";

import {
  canReadOrganizationWorkflow,
  resolveOrganizationAccess,
  type OrganizationAccessFailureReason,
} from "@/lib/auth/organizationAccess";

import {
  buildDashboardSummary,
} from "@/lib/dashboard/dashboardSummary";

import {
  getDashboardAssessmentPreview,
} from "@/lib/dashboard/dashboardAssessmentPreview";

function organizationAccessFailure(
  reason: OrganizationAccessFailureReason
) {
  const unauthenticated =
    reason === "MISSING_TOKEN" ||
    reason === "INVALID_TOKEN" ||
    reason === "INVALID_IDENTITY" ||
    reason === "USER_NOT_FOUND";

  return privateJson(
    {
      success: false,
      message: unauthenticated
        ? "Unauthorized"
        : "Organisation access denied.",
    },
    { status: unauthenticated ? 401 : 403 }
  );
}

export async function GET(request: NextRequest) {
  try {
    const access = await resolveOrganizationAccess(request);

    if (!access.authorized) {
      return organizationAccessFailure(access.reason);
    }

    if (!canReadOrganizationWorkflow(access.context)) {
      return privateJson(
        {
          success: false,
          message: "Organisation access denied.",
        },
        { status: 403 }
      );
    }

    const { user, organization: authorized } =
      access.context;

    const organization = await prisma.organization.findUnique({
      where: {
        id: authorized.id,
      },
      select: {
        name: true,
        _count: {
          select: {
            documents: true,
            assessments: true,
          },
        },
      },
    });

    if (!organization) {
      return privateJson(
        {
          success: false,
          message: "Organisation not found.",
        },
        { status: 404 }
      );
    }

    const records = await prisma.workflowProgress.findMany({
      where: {
        organizationId: authorized.id,
      },
      select: {
        workflowId: true,
        completedStepIds: true,
        progress: true,
        completed: true,
      },
    });

    const assessmentPreview =
      await getDashboardAssessmentPreview(
        authorized.id,
        access.context.membership.role
      );

    const summary = buildDashboardSummary({
      viewerName: user.fullName,
      organizationName: organization.name,
      documentsCount: organization._count.documents,
      assessmentsCount: organization._count.assessments,
      records,
      assessmentPreview,
    });

    return privateJson({
      success: true,
      summary,
    });
  } catch {
    console.error("GET /api/dashboard failed");

    return privateJson(
      {
        success: false,
        message: "Unable to load dashboard.",
      },
      { status: 500 }
    );
  }
}
