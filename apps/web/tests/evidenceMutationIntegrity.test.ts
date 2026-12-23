import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  database: {
    assessment: { findUnique: vi.fn() },
    complianceRequirement: { findUnique: vi.fn() },
    document: { findUnique: vi.fn() },
    evidence: {
      findUnique: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: mocks.transaction },
}));

import {
  createComplianceEvidence,
  updatePendingComplianceEvidence,
  decideComplianceEvidence,
} from "@/lib/compliance/evidenceMutationService";

const context = {
  organization: { id: "qa-organization" },
  membership: { role: "OWNER" },
  user: { id: "qa-reviewer" },
} as unknown as Parameters<typeof createComplianceEvidence>[0];

const assessment = {
  id: "qa-assessment",
  organizationId: "qa-organization",
  frameworkId: "qa-framework",
  status: "IN_PROGRESS",
  currentAuthority: {
    assessmentId: "qa-assessment",
    organizationId: "qa-organization",
    frameworkId: "qa-framework",
  },
};

const input = {
  assessmentId: "qa-assessment",
  requirementId: "qa-requirement",
  documentId: "qa-document",
  title: "Synthetic evidence",
  fileUrl: "https://example.invalid/untrusted",
};

const evidence = {
  id: "qa-evidence",
  assessmentId: "qa-assessment",
  requirementId: "qa-requirement",
  documentId: "qa-document",
  title: "Synthetic evidence",
  fileUrl: "legacy-reference",
  notes: null,
  status: "PENDING",
  updatedAt: new Date(0),
  assessment: {
    organizationId: "qa-organization",
    frameworkId: "qa-framework",
  },
};

describe("Evidence mutation integrity", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.database.assessment.findUnique.mockResolvedValue(assessment);

    mocks.database.complianceRequirement.findUnique.mockResolvedValue({
      id: "qa-requirement",
      frameworkId: "qa-framework",
      active: true,
    });

    mocks.database.document.findUnique.mockResolvedValue({
      id: "qa-document",
      organizationId: "qa-organization",
    });

    mocks.database.evidence.findUnique.mockResolvedValue(evidence);
    mocks.database.evidence.updateMany.mockResolvedValue({ count: 1 });

    // Exercise the transaction callback but deliberately prevent
    // commit and therefore prevent post-commit recalculation.
    mocks.transaction.mockImplementation(
      async (
        callback: (database: typeof mocks.database) => Promise<unknown>
      ) => {
        await callback(mocks.database);
        throw new Error("Synthetic rollback");
      }
    );
  });

  it("blocks evidence creation for completed assessments", async () => {
    mocks.database.assessment.findUnique.mockResolvedValue({
      ...assessment,
      status: "COMPLETED",
    });

    expect(await createComplianceEvidence(context, input)).toMatchObject({
      success: false,
      reason: "ASSESSMENT_NOT_MUTABLE",
      mutationCommitted: false,
    });

    expect(mocks.database.evidence.create).not.toHaveBeenCalled();
  });

  it("blocks evidence creation for superseded assessments", async () => {
    mocks.database.assessment.findUnique.mockResolvedValue({
      ...assessment,
      currentAuthority: null,
    });

    expect(await createComplianceEvidence(context, input)).toMatchObject({
      success: false,
      reason: "ASSESSMENT_NOT_CURRENT",
    });

    expect(mocks.database.evidence.create).not.toHaveBeenCalled();
  });

  it("blocks mismatched assessment authority", async () => {
    mocks.database.assessment.findUnique.mockResolvedValue({
      ...assessment,
      currentAuthority: {
        ...assessment.currentAuthority,
        organizationId: "foreign-organization",
      },
    });

    expect(await createComplianceEvidence(context, input)).toMatchObject({
      reason: "ASSESSMENT_NOT_CURRENT",
    });

    expect(mocks.database.evidence.create).not.toHaveBeenCalled();
  });

  it("rejects evidence without a requirement", async () => {
    expect(await createComplianceEvidence(context, {
      ...input,
      requirementId: null,
    })).toMatchObject({
      reason: "EVIDENCE_ASSOCIATION_REQUIRED",
    });

    expect(mocks.database.evidence.create).not.toHaveBeenCalled();
  });

  it("rejects evidence without a document", async () => {
    expect(await createComplianceEvidence(context, {
      ...input,
      documentId: null,
    })).toMatchObject({
      reason: "EVIDENCE_ASSOCIATION_REQUIRED",
    });

    expect(mocks.database.evidence.create).not.toHaveBeenCalled();
  });

  it("rejects inactive requirements", async () => {
    mocks.database.complianceRequirement.findUnique.mockResolvedValue({
      id: "qa-requirement",
      frameworkId: "qa-framework",
      active: false,
    });

    expect(await createComplianceEvidence(context, input)).toMatchObject({
      reason: "REQUIREMENT_INACTIVE",
    });

    expect(mocks.database.evidence.create).not.toHaveBeenCalled();
  });

  it("rejects requirements from another framework", async () => {
    mocks.database.complianceRequirement.findUnique.mockResolvedValue({
      id: "qa-requirement",
      frameworkId: "foreign-framework",
      active: true,
    });

    expect(await createComplianceEvidence(context, input)).toMatchObject({
      reason: "REQUIREMENT_FRAMEWORK_MISMATCH",
    });

    expect(mocks.database.evidence.create).not.toHaveBeenCalled();
  });

  it("rejects foreign documents", async () => {
    mocks.database.document.findUnique.mockResolvedValue({
      id: "qa-document",
      organizationId: "foreign-organization",
    });

    expect(await createComplianceEvidence(context, input)).toMatchObject({
      reason: "DOCUMENT_ACCESS_DENIED",
    });

    expect(mocks.database.evidence.create).not.toHaveBeenCalled();
  });

  it("derives the private document path in the domain service", async () => {
    await createComplianceEvidence(context, input);

    expect(mocks.database.evidence.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fileUrl: "/api/documents/qa-document/download",
          status: "PENDING",
        }),
      })
    );
  });

  it("blocks pending evidence edits for historical assessments", async () => {
    mocks.database.assessment.findUnique.mockResolvedValue({
      ...assessment,
      status: "COMPLETED",
    });

    expect(await updatePendingComplianceEvidence(
      context, "qa-evidence", { title: "Updated evidence" }
    )).toMatchObject({
      reason: "ASSESSMENT_NOT_MUTABLE",
    });

    expect(mocks.database.evidence.updateMany).not.toHaveBeenCalled();
  });

  it("blocks verification for superseded assessments", async () => {
    mocks.database.assessment.findUnique.mockResolvedValue({
      ...assessment,
      currentAuthority: null,
    });

    expect(await decideComplianceEvidence(
      context, "qa-evidence", "VERIFIED"
    )).toMatchObject({
      reason: "ASSESSMENT_NOT_CURRENT",
    });

    expect(mocks.database.evidence.updateMany).not.toHaveBeenCalled();
  });

  it("blocks verification without a linked document", async () => {
    mocks.database.evidence.findUnique.mockResolvedValue({
      ...evidence,
      documentId: null,
    });

    expect(await decideComplianceEvidence(
      context, "qa-evidence", "VERIFIED"
    )).toMatchObject({
      reason: "EVIDENCE_ASSOCIATION_REQUIRED",
    });

    expect(mocks.database.evidence.updateMany).not.toHaveBeenCalled();
  });

  it("blocks verification without a linked requirement", async () => {
    mocks.database.evidence.findUnique.mockResolvedValue({
      ...evidence,
      requirementId: null,
    });

    expect(await decideComplianceEvidence(
      context, "qa-evidence", "VERIFIED"
    )).toMatchObject({
      reason: "EVIDENCE_ASSOCIATION_REQUIRED",
    });

    expect(mocks.database.evidence.updateMany).not.toHaveBeenCalled();
  });

  it("preserves the authenticated reviewer and private download path", async () => {
    await decideComplianceEvidence(context, "qa-evidence", "VERIFIED");

    expect(mocks.database.evidence.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "VERIFIED",
          verifiedById: "qa-reviewer",
          fileUrl: "/api/documents/qa-document/download",
        }),
      })
    );
  });

  it("preserves authorised rejection of invalid existing evidence", async () => {
    mocks.database.evidence.findUnique.mockResolvedValue({
      ...evidence,
      documentId: null,
      status: "VERIFIED",
    });

    await decideComplianceEvidence(
      context, "qa-evidence", "REJECTED", "Evidence invalid"
    );

    expect(mocks.database.evidence.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "REJECTED",
          verifiedById: "qa-reviewer",
        }),
      })
    );
  });
});
