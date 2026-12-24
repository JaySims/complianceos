import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { privateJson } from "@/lib/http/privateResponse";
import { readJsonObject } from "@/lib/http/readJsonObject";
import { resolveOrganizationAccess } from "@/lib/auth/organizationAccess";
import { canReviewOrganizationDocuments } from "@/lib/documents/documentReviewPolicy";
import { recalculateDocumentCompliance } from "@/lib/compliance/complianceRecalculationOrchestrator";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function failure(error: string, status: number) {
  return privateJson(
    { success: false, error },
    { status }
  );
}

export async function POST(
  request: NextRequest,
  route: RouteContext
) {
  try {
    const access = await resolveOrganizationAccess(request);

    if (!access.authorized) {
      return failure(
        "Authentication or organisation access required.",
        401
      );
    }

    if (!canReviewOrganizationDocuments(
      access.context.membership.role
    )) {
      return failure(
        "You do not have permission to review documents.",
        403
      );
    }

    const origin = request.headers.get("origin");

    if (origin && origin !== request.nextUrl.origin) {
      return failure("Invalid request origin.", 403);
    }

    if (
      request.headers.get("content-type")
        ?.split(";")[0].trim().toLowerCase() !==
        "application/json"
    ) {
      return failure("JSON request required.", 415);
    }

    const { id } = await route.params;

    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
      return failure("Invalid document ID.", 400);
    }

    const body = await readJsonObject(request);

    if (
      !body ||
      Object.keys(body).length !== 1 ||
      (
        body.decision !== "VERIFIED" &&
        body.decision !== "REJECTED"
      )
    ) {
      return failure("Invalid document review decision.", 400);
    }

    const decision = body.decision;
    const organizationId = access.context.organization.id;
    const user = access.context.user;
    const now = new Date();

    const result = await prisma.$transaction(
      async tx => {
        const document = await tx.document.findFirst({
          where: { id, organizationId },
          select: {
            id: true,
            status: true,
            verified: true,
            verifiedAt: true,
            verifiedById: true,
            expiresAt: true,
            updatedAt: true,
          },
        });

        if (!document) {
          return { kind: "not-found" } as const;
        }

        // An identical recorded decision may safely retry
        // recalculation without rewriting the review or audit.
        if (document.status === decision) {
          const consistent =
            decision === "VERIFIED"
              ? (
                  document.verified &&
                  document.verifiedAt !== null &&
                  Boolean(document.verifiedById)
                )
              : (
                  !document.verified &&
                  document.verifiedAt === null &&
                  document.verifiedById === null
                );

          if (!consistent) {
            return {
              kind: "conflict",
              message: "Document review state is inconsistent.",
            } as const;
          }

          return {
            kind: "recorded",
            changed: false,
          } as const;
        }

        if (
          document.status !== "PENDING" ||
          document.verified ||
          document.verifiedAt !== null ||
          document.verifiedById !== null
        ) {
          return {
            kind: "conflict",
            message: "Only pending documents may receive an initial review.",
          } as const;
        }

        if (
          decision === "VERIFIED" &&
          document.expiresAt &&
          document.expiresAt <= now
        ) {
          return {
            kind: "conflict",
            message: "An expired document cannot be verified.",
          } as const;
        }

        const verified = decision === "VERIFIED";

        const update = await tx.document.updateMany({
          where: {
            id,
            organizationId,
            status: "PENDING",
            updatedAt: document.updatedAt,
            ...(verified ? {
              OR: [
                { expiresAt: null },
                { expiresAt: { gt: now } },
              ],
            } : {}),
          },
          data: {
            status: decision,
            verified,
            verifiedAt: verified ? now : null,
            verifiedById: verified ? user.id : null,
          },
        });

        if (update.count !== 1) {
          return {
            kind: "conflict",
            message: "Document changed during review. Refresh and retry.",
          } as const;
        }

        await tx.auditLog.create({
          data: {
            action: verified
              ? "DOCUMENT_VERIFIED"
              : "DOCUMENT_REJECTED",
            entity: "Document",
            entityId: id,
            userEmail: user.email,
          },
        });

        return {
          kind: "recorded",
          changed: true,
        } as const;
      },
      { isolationLevel: "Serializable" }
    );

    if (result.kind === "not-found") {
      return failure("Document not found.", 404);
    }

    if (result.kind === "conflict") {
      return failure(result.message, 409);
    }

    // The review transaction has committed. Reuse the existing
    // governed document-level recalculation orchestrator.
    let recalculated = false;

    try {
      const calculation = await recalculateDocumentCompliance(
        organizationId,
        id,
        now
      );

      recalculated = calculation.success;
    } catch {
      recalculated = false;
    }

    if (!recalculated) {
      return privateJson({
        success: false,
        decisionRecorded: true,
        recalculated: false,
        error:
          "Document review is recorded, but compliance recalculation did not complete. Retry the same decision.",
      }, { status: 503 });
    }

    return privateJson({
      success: true,
      status: decision,
      decisionRecorded: true,
      changed: result.changed,
      recalculated: true,
    }, { status: 200 });
  } catch {
    return failure(
      "Unable to confirm the document review. Refresh before retrying.",
      500
    );
  }
}
