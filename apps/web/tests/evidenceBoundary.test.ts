import { describe, expect, it } from "vitest";

import {
  validateCreateEvidenceHttpInput,
  validateUpdateEvidenceHttpInput,
  serializeEvidenceMutationRecord,
  invalidEvidenceRequest,
} from "@/lib/compliance/evidenceHttp";

import {
  serializeEvidenceQueryRecord,
} from "@/lib/compliance/evidenceQueryHttp";

const valid = {
  assessmentId: "qa-assessment",
  requirementId: "qa-requirement",
  documentId: "qa-document",
  title: "Synthetic evidence",
};

describe("Private evidence HTTP boundary", () => {
  it("derives the document download path on the server", () => {
    const result = validateCreateEvidenceHttpInput(valid);

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.value.fileUrl).toBe(
        "/api/documents/qa-document/download"
      );
    }
  });

  it.each([
    { documentId: undefined },
    { documentId: null },
    { requirementId: undefined },
    { requirementId: null },
    { assessmentId: "" },
    { documentId: "../foreign" },
    { fileUrl: "https://example.invalid/file" },
    { status: "VERIFIED" },
    { verifiedById: "invented-reviewer" },
  ])("rejects invalid creation input %j", modification => {
    expect(
      validateCreateEvidenceHttpInput({
        ...valid,
        ...modification,
      }).success
    ).toBe(false);
  });

  it("rejects direct file reference changes", () => {
    expect(
      validateUpdateEvidenceHttpInput({
        fileUrl: "https://example.invalid/file",
      }).success
    ).toBe(false);
  });

  it("derives a replacement document reference", () => {
    const result = validateUpdateEvidenceHttpInput({
      documentId: "replacement-document",
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.value.fileUrl).toBe(
        "/api/documents/replacement-document/download"
      );
    }
  });

  it("rejects removal of document associations", () => {
    expect(
      validateUpdateEvidenceHttpInput({
        documentId: null,
      }).success
    ).toBe(false);
  });

  it("rejects removal of requirement associations", () => {
    expect(
      validateUpdateEvidenceHttpInput({
        requirementId: null,
      }).success
    ).toBe(false);
  });

  const record = {
    id: "qa-evidence",
    title: "Synthetic evidence",
    fileUrl: "private/internal/path",
    assessmentId: "qa-assessment",
    documentId: "qa-document",
    requirementId: "qa-requirement",
    status: "PENDING" as const,
    verifiedAt: null,
    verifiedById: "internal-user-id",
    notes: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };

  it("withholds internal mutation response fields", () => {
    const result = serializeEvidenceMutationRecord(record);

    expect(result).not.toHaveProperty("fileUrl");
    expect(result).not.toHaveProperty("verifiedById");
    expect(result.documentId).toBe("qa-document");
  });

  it("withholds internal query response fields", () => {
    const result = serializeEvidenceQueryRecord({
      ...record,
      assessment: {
        id: "qa-assessment",
        title: "Synthetic assessment",
        score: null,
        status: "DRAFT",
        frameworkId: "qa-framework",
      },
      requirement: null,
      document: null,
    });

    expect(result).not.toHaveProperty("fileUrl");
    expect(result).not.toHaveProperty("verifiedById");
  });

  it("returns private non-cacheable validation errors", () => {
    const response = invalidEvidenceRequest();

    expect(response.status).toBe(400);

    const cache = response.headers.get("cache-control") ?? "";

    expect(cache).toMatch(/private/i);
    expect(cache).toMatch(/no-store/i);
  });
});
