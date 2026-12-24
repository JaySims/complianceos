
import { NextRequest } from "next/server";
import { privateJson } from "@/lib/http/privateResponse";

import {
  canReadOrganizationWorkflow,
  resolveOrganizationAccess,
} from "@/lib/auth/organizationAccess";
import { prisma } from "@/lib/prisma";
import { canReviewOrganizationDocuments } from "@/lib/documents/documentReviewPolicy";

export const runtime = "nodejs";

function errorResponse(message: string, status: number) {
  return privateJson(
    { error: message },
    {
      status,
    },
  );
}

export async function GET(request: NextRequest) {
  try {
    const access = await resolveOrganizationAccess(request);

    if (!access.authorized) {
      return errorResponse(
        "Authentication or organisation access required.",
        401,
      );
    }

    if (!canReadOrganizationWorkflow(access.context)) {
      return errorResponse(
        "You do not have permission to read organisation documents.",
        403,
      );
    }

    const documents = await prisma.document.findMany({
      where: {
        organizationId: access.context.organization.id,
      },
      orderBy: [
        {
          uploadedAt: "desc",
        },
        {
          id: "desc",
        },
      ],
      select: {
        id: true,
        documentType: true,
        fileName: true,
        fileSize: true,
        mimeType: true,
        verified: true,
        status: true,
        issuedAt: true,
        expiresAt: true,
        verifiedAt: true,
        uploadedAt: true,
        updatedAt: true,
      },
    });

    return privateJson(
      {
        documents,
        canReviewDocuments: canReviewOrganizationDocuments(
          access.context.membership.role
        ),
      },
      {
        status: 200,
      },
    );
  } catch {
    return errorResponse(
      "Unable to retrieve organisation documents. Please try again.",
      500,
    );
  }
}
