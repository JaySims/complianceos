import { privateJson } from "@/lib/http/privateResponse";

import {
  EvidenceVerificationStatus,
} from "@prisma/client";

import type {
  OrganizationAccessFailureReason,
} from "@/lib/auth/organizationAccess";

import type {
  CreateEvidenceInput,
  EvidenceMutationFailure,
  EvidenceMutationRecord,
  EvidenceMutationResult,
  EvidenceVerificationDecision,
  UpdatePendingEvidenceInput,
} from "@/lib/compliance/evidenceMutationService";


/*
 * ============================================================
 * COMPLIANCEOS — EVIDENCE HTTP ADAPTER
 * ============================================================
 *
 * PURPOSE
 *
 * This module translates between the untrusted HTTP boundary
 * and the locked Evidence Mutation domain boundary.
 *
 * It owns:
 *
 * - request-shape validation
 * - primitive HTTP input normalization
 * - organization-access HTTP responses
 * - Evidence domain-result HTTP translation
 * - Evidence JSON serialization
 *
 * It does NOT own:
 *
 * - authentication
 * - organization resolution
 * - Evidence persistence
 * - compliance calculations
 * - verification authority
 * - recalculation orchestration
 * - Trust Score
 * - Executive AI
 * - workflow state
 *
 * The locked Evidence Mutation service remains authoritative
 * for compliance mutation semantics.
 * ============================================================
 */


/*
 * ============================================================
 * GENERIC HTTP TYPES
 * ============================================================
 */

type UnknownRecord =
  Record<string, unknown>;

export type EvidenceHttpValidationSuccess<T> = {
  success: true;
  value: T;
};

export type EvidenceHttpValidationFailure = {
  success: false;
  message: string;
};

export type EvidenceHttpValidationResult<T> =
  | EvidenceHttpValidationSuccess<T>
  | EvidenceHttpValidationFailure;


/*
 * ============================================================
 * REQUEST BODY CONTRACTS
 * ============================================================
 */

export type EvidenceDecisionHttpInput = {
  decision: EvidenceVerificationDecision;
  notes?: string | null;
};


/*
 * ============================================================
 * BASIC VALUE HELPERS
 * ============================================================
 */

function isRecord(
  value: unknown
): value is UnknownRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}


function isNonEmptyString(
  value: unknown
): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
}


function isNullableString(
  value: unknown
): value is string | null {
  return (
    value === null ||
    typeof value === "string"
  );
}


function hasOwn(
  value: UnknownRecord,
  key: string
): boolean {
  return Object.prototype.hasOwnProperty.call(
    value,
    key
  );
}


/*
 * ============================================================
 * CREATE INPUT VALIDATION
 * ============================================================
 */

function isEvidenceReference(value: unknown): value is string {
  return isNonEmptyString(value) &&
    /^[A-Za-z0-9_-]{1,128}$/.test(value.trim());
}

function evidenceDownloadPath(documentId: string): string {
  return `/api/documents/${encodeURIComponent(documentId)}/download`;
}

export function validateCreateEvidenceHttpInput(
  body: unknown
): EvidenceHttpValidationResult<CreateEvidenceInput> {
  if (!isRecord(body)) {
    return { success: false, message: "Invalid request body." };
  }

  const allowedKeys = new Set([
    "assessmentId",
    "requirementId",
    "documentId",
    "title",
    "notes",
  ]);

  if (Object.keys(body).some(key => !allowedKeys.has(key))) {
    return {
      success: false,
      message: "Request body contains unsupported fields.",
    };
  }

  if (!isEvidenceReference(body.assessmentId)) {
    return { success: false, message: "A valid assessmentId is required." };
  }

  if (!isEvidenceReference(body.requirementId)) {
    return { success: false, message: "A valid requirementId is required." };
  }

  if (!isEvidenceReference(body.documentId)) {
    return { success: false, message: "A valid documentId is required." };
  }

  if (!isNonEmptyString(body.title) || body.title.trim().length > 200) {
    return { success: false, message: "A title of up to 200 characters is required." };
  }

  if (
    hasOwn(body, "notes") &&
    (!isNullableString(body.notes) ||
      (typeof body.notes === "string" && body.notes.length > 4000))
  ) {
    return { success: false, message: "Invalid evidence notes." };
  }

  const documentId = body.documentId.trim();

  const value: CreateEvidenceInput = {
    assessmentId: body.assessmentId.trim(),
    requirementId: body.requirementId.trim(),
    documentId,
    title: body.title.trim(),
    fileUrl: evidenceDownloadPath(documentId),
  };

  if (hasOwn(body, "notes")) {
    value.notes = body.notes as string | null;
  }

  return { success: true, value };
}


/*
 * ============================================================
 * UPDATE INPUT VALIDATION
 * ============================================================
 */

export function validateUpdateEvidenceHttpInput(
  body: unknown
): EvidenceHttpValidationResult<UpdatePendingEvidenceInput> {
  if (!isRecord(body)) {
    return { success: false, message: "Invalid request body." };
  }

  const allowedKeys = new Set([
    "title",
    "requirementId",
    "documentId",
    "notes",
  ]);

  const keys = Object.keys(body);

  if (keys.length === 0 || keys.some(key => !allowedKeys.has(key))) {
    return { success: false, message: "Invalid or unsupported evidence fields." };
  }

  const value: UpdatePendingEvidenceInput = {};

  if (hasOwn(body, "title")) {
    if (!isNonEmptyString(body.title) || body.title.trim().length > 200) {
      return { success: false, message: "Invalid evidence title." };
    }

    value.title = body.title.trim();
  }

  if (hasOwn(body, "requirementId")) {
    if (!isEvidenceReference(body.requirementId)) {
      return { success: false, message: "Invalid requirementId." };
    }

    value.requirementId = body.requirementId.trim();
  }

  if (hasOwn(body, "documentId")) {
    if (!isEvidenceReference(body.documentId)) {
      return { success: false, message: "Invalid documentId." };
    }

    value.documentId = body.documentId.trim();
    value.fileUrl = evidenceDownloadPath(value.documentId);
  }

  if (hasOwn(body, "notes")) {
    if (
      !isNullableString(body.notes) ||
      (typeof body.notes === "string" && body.notes.length > 4000)
    ) {
      return { success: false, message: "Invalid evidence notes." };
    }

    value.notes = body.notes;
  }

  return { success: true, value };
}


/*
 * ============================================================
 * DECISION INPUT VALIDATION
 * ============================================================
 */

export function validateEvidenceDecisionHttpInput(
  body: unknown
): EvidenceHttpValidationResult<EvidenceDecisionHttpInput> {
  if (!isRecord(body)) {
    return {
      success: false,
      message: "Invalid request body.",
    };
  }

  const allowedKeys =
    new Set([
      "decision",
      "notes",
    ]);

  if (
    Object.keys(body).some(
      (key) => !allowedKeys.has(key)
    )
  ) {
    return {
      success: false,
      message:
        "Request body contains unsupported fields.",
    };
  }

  if (
    body.decision !==
      EvidenceVerificationStatus.VERIFIED &&
    body.decision !==
      EvidenceVerificationStatus.REJECTED
  ) {
    return {
      success: false,
      message:
        "decision must be VERIFIED or REJECTED.",
    };
  }

  if (
    hasOwn(body, "notes") &&
    !isNullableString(
      body.notes
    )
  ) {
    return {
      success: false,
      message:
        "notes must be a string or null.",
    };
  }

  const input:
    EvidenceDecisionHttpInput = {
      decision:
        body.decision,
    };

  if (hasOwn(body, "notes")) {
    input.notes =
      body.notes as string | null;
  }

  return {
    success: true,
    value: input,
  };
}


/*
 * ============================================================
 * ORGANIZATION ACCESS FAILURE
 * ============================================================
 */

export function evidenceOrganizationAccessFailure(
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

      message:
        unauthenticated
          ? "Unauthorized"
          : "Organisation access denied.",

      reason,
    },
    {
      status:
        unauthenticated
          ? 401
          : 403,
    }
  );
}


/*
 * ============================================================
 * EVIDENCE SERIALIZATION
 * ============================================================
 */

export function serializeEvidenceMutationRecord(
  evidence: EvidenceMutationRecord
) {
  return {
    id:
      evidence.id,

    title:
      evidence.title,

    assessmentId:
      evidence.assessmentId,

    documentId:
      evidence.documentId,

    requirementId:
      evidence.requirementId,

    status:
      evidence.status,

    verifiedAt:
      evidence.verifiedAt
        ? evidence.verifiedAt.toISOString()
        : null,

    notes:
      evidence.notes,

    createdAt:
      evidence.createdAt.toISOString(),

    updatedAt:
      evidence.updatedAt.toISOString(),
  };
}


/*
 * ============================================================
 * DOMAIN FAILURE → HTTP STATUS
 * ============================================================
 */

export function evidenceMutationFailureStatus(
  failure: EvidenceMutationFailure
): number {
  switch (failure.reason) {
    case "EVIDENCE_WRITE_FORBIDDEN":
    case "EVIDENCE_VERIFICATION_FORBIDDEN":
    case "ASSESSMENT_ACCESS_DENIED":
    case "DOCUMENT_ACCESS_DENIED":
    case "EVIDENCE_ACCESS_DENIED":
      return 403;

    case "ASSESSMENT_NOT_FOUND":
    case "REQUIREMENT_NOT_FOUND":
    case "DOCUMENT_NOT_FOUND":
    case "EVIDENCE_NOT_FOUND":
      return 404;

    case "ASSESSMENT_NOT_CURRENT":
    case "ASSESSMENT_NOT_MUTABLE":
    case "EVIDENCE_ASSOCIATION_REQUIRED":
    case "REQUIREMENT_INACTIVE":
    case "REQUIREMENT_FRAMEWORK_MISMATCH":
    case "EVIDENCE_NOT_PENDING":
    case "INVALID_EVIDENCE_STATUS":
    case "EVIDENCE_CHANGED_DURING_MUTATION":
      return 409;

    case "MUTATION_COMMITTED_RECALCULATION_FAILED":
      return 503;

    case "EVIDENCE_MUTATION_FAILED":
    default:
      return 500;
  }
}


/*
 * ============================================================
 * DOMAIN RESULT → HTTP RESPONSE
 * ============================================================
 */

export function evidenceMutationHttpResponse(
  result: EvidenceMutationResult,
  successStatus = 200
) {
  if (!result.success) {
    return privateJson(
      {
        success: false,

        message:
          result.message,

        reason:
          result.reason,

        mutationCommitted:
          result.mutationCommitted,
      },
      {
        status:
          evidenceMutationFailureStatus(
            result
          ),
      }
    );
  }

  return privateJson(
    {
      success: true,

      evidence:
        serializeEvidenceMutationRecord(
          result.evidence
        ),

      recalculated:
        result.recalculated,
    },
    {
      status:
        successStatus,
    }
  );
}


/*
 * ============================================================
 * INVALID REQUEST RESPONSE
 * ============================================================
 */

export function invalidEvidenceRequest(
  message = "Invalid request body."
) {
  return privateJson(
    {
      success: false,
      message,
    },
    {
      status: 400,
    }
  );
}
