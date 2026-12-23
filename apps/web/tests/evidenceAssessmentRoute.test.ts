import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  read: vi.fn(),
  requirements: vi.fn(),
  canRead: vi.fn(),
  canSubmit: vi.fn(),
  canReview: vi.fn(),
}));

vi.mock("@/lib/auth/organizationAccess", () => ({
  resolveOrganizationAccess: mocks.access,
}));

vi.mock("@/lib/compliance/assessmentComplianceReadService", () => ({
  getCurrentAssessmentComplianceRead: mocks.read,
}));

vi.mock("@/lib/compliance/evidenceMutationService", () => ({
  canReadComplianceEvidence: mocks.canRead,
  canSubmitComplianceEvidence: mocks.canSubmit,
  canVerifyComplianceEvidence: mocks.canReview,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    complianceRequirement: {
      findMany: mocks.requirements,
    },
  },
}));

import { GET } from "@/app/api/compliance/assessment/route";

const result = {
  success: true,
  mode: "LIVE",
  assessment: {
    id: "qa-assessment",
    organizationId: "qa-organization",
    frameworkId: "qa-framework",
    title: "Synthetic assessment",
    status: "IN_PROGRESS",
    persistedScore: 40,
  },
  score: 40,
  scoreSource: "LIVE_CALCULATION",
  applicabilityCoverage: {
    applicableRequirementIds: ["qa-applicable"],
    notApplicableRequirementIds: ["qa-not-applicable"],
    undeterminedRequirementIds: ["qa-undetermined"],
  },
  coverageSource: "LIVE_CALCULATION",
  calculation: {
    internalReference: "must-not-be-returned",
  },
};

function request(query = "?frameworkId=qa-framework") {
  return new NextRequest(
    "https://example.invalid/api/compliance/assessment" + query
  );
}

function expectPrivate(response: Response) {
  const cache = response.headers.get("cache-control") ?? "";
  expect(cache).toMatch(/private/i);
  expect(cache).toMatch(/no-store/i);
}

describe("Evidence assessment workspace API", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.access.mockResolvedValue({
      authorized: true,
      context: {
        organization: { id: "qa-organization" },
        membership: { role: "OWNER" },
      },
    });

    mocks.canRead.mockReturnValue(true);
    mocks.canSubmit.mockReturnValue(true);
    mocks.canReview.mockReturnValue(true);
    mocks.read.mockResolvedValue(result);

    mocks.requirements.mockResolvedValue([
      { id: "qa-applicable", code: "A", title: "Applicable requirement" },
      { id: "qa-not-applicable", code: "B", title: "Excluded requirement" },
      { id: "qa-undetermined", code: "C", title: "Undetermined requirement" },
      { id: "qa-unknown", code: "D", title: "Unknown requirement" },
    ]);
  });

  it("requires authentication and prevents caching", async () => {
    mocks.access.mockResolvedValue({
      authorized: false,
      reason: "MISSING_TOKEN",
    });

    const response = await GET(request());

    expect(response.status).toBe(401);
    expectPrivate(response);
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it("enforces evidence read permission", async () => {
    mocks.canRead.mockReturnValue(false);

    const response = await GET(request());

    expect(response.status).toBe(403);
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it("rejects missing framework identifiers", async () => {
    const response = await GET(request(""));

    expect(response.status).toBe(400);
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it("returns scoped requirements and a minimal assessment projection", async () => {
    const response = await GET(request());
    const data = await response.json();

    expect(response.status).toBe(200);
    expectPrivate(response);

    expect(mocks.read).toHaveBeenCalledWith(
      "qa-organization",
      "qa-framework"
    );

    expect(mocks.requirements).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { frameworkId: "qa-framework", active: true },
      })
    );

    expect(data.assessment).not.toHaveProperty("organizationId");
    expect(data.assessment).not.toHaveProperty("persistedScore");
    expect(data).not.toHaveProperty("calculation");

    expect(data.score).toBe(40);

    expect(data.requirements.map(
      (item: { applicability: string }) => item.applicability
    )).toEqual([
      "APPLICABLE",
      "NOT_APPLICABLE",
      "UNDETERMINED",
      "UNKNOWN",
    ]);

    expect(data.evidencePermissions).toEqual({
      canSubmit: true,
      canReview: true,
    });
  });

  it("provides historical assessments without mutation permissions", async () => {
    mocks.read.mockResolvedValue({
      ...result,
      mode: "HISTORICAL",
      assessment: {
        ...result.assessment,
        status: "COMPLETED",
      },
      scoreSource: "PERSISTED_HISTORICAL",
      applicabilityCoverage: null,
      coverageSource: "HISTORICAL_UNAVAILABLE",
      calculation: null,
    });

    const response = await GET(request());
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.requirements).toEqual([]);
    expect(data.evidencePermissions).toEqual({
      canSubmit: false,
      canReview: false,
    });

    expect(mocks.requirements).not.toHaveBeenCalled();
  });

  it("rejects mismatched organisational assessment authority", async () => {
    mocks.read.mockResolvedValue({
      ...result,
      assessment: {
        ...result.assessment,
        organizationId: "foreign-organization",
      },
    });

    const response = await GET(request());

    expect(response.status).toBe(409);
    expect(mocks.requirements).not.toHaveBeenCalled();
  });

  it("keeps server failures private", async () => {
    mocks.requirements.mockRejectedValue(
      new Error("Synthetic database failure")
    );

    const response = await GET(request());
    const data = await response.json();

    expect(response.status).toBe(500);
    expectPrivate(response);

    expect(data.message).not.toContain("Synthetic database failure");
  });

  it("preserves distinct submission and review permissions", async () => {
    mocks.canSubmit.mockReturnValue(false);
    mocks.canReview.mockReturnValue(true);

    const response = await GET(request());
    const data = await response.json();

    expect(data.evidencePermissions).toEqual({
      canSubmit: false,
      canReview: true,
    });
  });
});
