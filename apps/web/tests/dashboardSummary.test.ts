import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { NextRequest } from "next/server";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  buildDashboardSummary,
} from "@/lib/dashboard/dashboardSummary";

import {
  executiveWorkflowDefinitions,
} from "@/lib/workflows/executiveWorkflowDefinitions";

import ExecutiveWorkflowRenderer from
  "@/components/workflows/ExecutiveWorkflowRenderer";

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  canRead: vi.fn(),
  organization: vi.fn(),
  workflows: vi.fn(),
  canReadEvidence: vi.fn(),
  portfolio: vi.fn(),
  assessmentRead: vi.fn(),
}));

vi.mock("@/lib/auth/organizationAccess", () => ({
  resolveOrganizationAccess: mocks.access,
  canReadOrganizationWorkflow: mocks.canRead,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    organization: {
      findUnique: mocks.organization,
    },
    workflowProgress: {
      findMany: mocks.workflows,
    },
  },
}));

vi.mock("@/lib/compliance/evidenceMutationService", () => ({
  canReadComplianceEvidence: mocks.canReadEvidence,
}));

vi.mock(
  "@/lib/compliance/organizationComplianceFrameworkPortfolioService",
  () => ({
    getOrganizationComplianceFrameworkPortfolio: mocks.portfolio,
  })
);

vi.mock("@/lib/compliance/assessmentComplianceReadService", () => ({
  getCurrentAssessmentComplianceRead: mocks.assessmentRead,
}));

import { GET } from "@/app/api/dashboard/route";

import AIMorningBriefing from "@/components/morning/AIMorningBriefing";

const record = {
  workflowId: "governance",
  completedStepIds: [
    "company-registration",
    "director-information",
  ],
  progress: 50,
  completed: false,
};

const input = {
  viewerName: "QA Administrator",
  organizationName: "QA Organisation",
  documentsCount: 1,
  assessmentsCount: 0,
  records: [record],
};

function request() {
  return new NextRequest(
    "http://localhost/api/dashboard?organizationId=foreign"
  );
}

beforeEach(() => {
  vi.clearAllMocks();

  mocks.access.mockResolvedValue({
    authorized: true,
    context: {
      user: {
        id: "qa-user",
        fullName: "QA Administrator",
      },
      organization: {
        id: "qa-organization",
      },
      membership: {
        role: "ADMIN",
      },
    },
  });

  mocks.canRead.mockReturnValue(true);
  mocks.canReadEvidence.mockReturnValue(true);

  mocks.portfolio.mockResolvedValue({
    success: true,
    organizationId: "qa-organization",
    entries: [],
  });

  mocks.assessmentRead.mockReset();
  mocks.assessmentRead.mockResolvedValue({
    success: false,
    reason: "ASSESSMENT_NOT_FOUND",
  });

  mocks.organization.mockResolvedValue({
    name: "QA Organisation",
    _count: {
      documents: 1,
      assessments: 0,
    },
  });

  mocks.workflows.mockResolvedValue([record]);
});

function portfolioEntry(frameworkId = "qa-framework") {
  return {
    authorityId: `${frameworkId}-authority`,
    organizationId: "qa-organization",
    framework: {
      id: frameworkId,
      name: `QA framework ${frameworkId}`,
      version: "QA-1.0",
      description: null,
    },
    assessmentId: `${frameworkId}-assessment`,
  };
}

function setPortfolio(ids = ["qa-framework"]) {
  mocks.portfolio.mockResolvedValueOnce({
    success: true,
    organizationId: "qa-organization",
    entries: ids.map(portfolioEntry),
  });
}

function liveRead(
  frameworkId = "qa-framework",
  score = 100,
  coveragePercentage: number | null = 100
) {
  return {
    success: true,
    mode: "LIVE",
    assessment: {
      id: `${frameworkId}-assessment`,
      organizationId: "qa-organization",
      frameworkId,
      title: "Synthetic QA Evidence Assessment",
    },
    score,
    applicabilityCoverage: {
      coveragePercentage,
      applicableRequirementIds: ["internal-requirement"],
    },
    calculation: {
      internal: true,
    },
  };
}

describe("Authoritative dashboard", () => {
  it("reports actual organisation facts", () => {
    const summary = buildDashboardSummary(input);

    expect(summary.documentsCount).toBe(1);
    expect(summary.completedTasks).toBe(2);
    expect(summary.totalTasks).toBe(14);
    expect(summary.workflows[0]).toMatchObject({
      workflowId: "governance",
      progress: 50,
      nextTask: "Ownership Structure",
    });
  });

  it("represents missing checklist records as empty", () => {
    const summary = buildDashboardSummary({
      ...input,
      records: [],
    });

    expect(summary.completedTasks).toBe(0);
    expect(summary.workflows.every(
      (workflow) => workflow.progress === 0
    )).toBe(true);
  });

  it("does not present inconsistent records as complete", () => {
    const summary = buildDashboardSummary({
      ...input,
      records: [{
        ...record,
        progress: 100,
        completed: true,
      }],
    });

    expect(summary.completedTasks).toBeNull();
    expect(summary.workflows[0].progress).toBeNull();
  });

  it("rejects unauthenticated dashboard requests", async () => {
    mocks.access.mockResolvedValueOnce({
      authorized: false,
      reason: "MISSING_TOKEN",
    });

    const response = await GET(request());

    expect(response.status).toBe(401);
    expect(mocks.organization).not.toHaveBeenCalled();
    expect(mocks.portfolio).not.toHaveBeenCalled();
    expect(mocks.assessmentRead).not.toHaveBeenCalled();
    expect(
      response.headers.get("cache-control")
    ).toContain("no-store");
  });

  it("rejects users without read authority", async () => {
    mocks.canRead.mockReturnValueOnce(false);

    const response = await GET(request());

    expect(response.status).toBe(403);
    expect(mocks.organization).not.toHaveBeenCalled();
    expect(mocks.portfolio).not.toHaveBeenCalled();
    expect(mocks.assessmentRead).not.toHaveBeenCalled();
  });

  it("uses the authorised organisation and minimal fields", async () => {
    const response = await GET(request());
    const body = await response.json();

    expect(response.status).toBe(200);

    expect(mocks.organization).toHaveBeenCalledWith({
      where: { id: "qa-organization" },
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

    expect(mocks.workflows).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: "qa-organization",
        },
      })
    );

    expect(body).toEqual({
      success: true,
      summary: buildDashboardSummary({
        ...input,
        assessmentPreview: {
          state: "empty",
          total: 0,
          entries: [],
        },
      }),
    });

    expect(JSON.stringify(body)).not.toContain("filePath");
    expect(JSON.stringify(body)).not.toContain("password");
    expect(JSON.stringify(body)).not.toContain("qa-user");
    expect(JSON.stringify(body)).not.toContain("qa-organization");

    const cache =
      response.headers.get("cache-control") || "";

    expect(cache).toContain("private");
    expect(cache).toContain("no-store");
  });

  it("withholds assessment results without evidence read authority", async () => {
    mocks.canReadEvidence.mockReturnValueOnce(false);

    const response = await GET(request());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.canReadEvidence).toHaveBeenCalledWith("ADMIN");
    expect(mocks.portfolio).not.toHaveBeenCalled();
    expect(mocks.assessmentRead).not.toHaveBeenCalled();
    expect(body.summary.assessmentPreview).toEqual({
      state: "restricted",
      total: null,
      entries: [],
    });
  });

  it("projects a governed live assessment without internal data", async () => {
    setPortfolio();
    mocks.assessmentRead.mockResolvedValueOnce(liveRead());

    const response = await GET(request());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.portfolio).toHaveBeenCalledWith("qa-organization");
    expect(mocks.assessmentRead).toHaveBeenCalledWith(
      "qa-organization",
      "qa-framework",
      expect.any(Date)
    );

    expect(body.summary.assessmentPreview).toEqual({
      state: "ready",
      total: 1,
      entries: [{
        frameworkId: "qa-framework",
        frameworkName: "QA framework qa-framework",
        frameworkVersion: "QA-1.0",
        state: "available",
        assessmentTitle: "Synthetic QA Evidence Assessment",
        mode: "LIVE",
        score: 100,
        coveragePercentage: 100,
      }],
    });

    expect(body.summary.completedTasks).toBe(2);
    expect(JSON.stringify(body)).not.toContain("internal-requirement");
    expect(JSON.stringify(body)).not.toContain("calculation");
    expect(JSON.stringify(body)).not.toContain("qa-organization");

    const html = renderToStaticMarkup(
      createElement(AIMorningBriefing, {
        summary: body.summary,
      })
    );

    expect(html).toContain("Authoritative framework assessments");
    expect(html).toContain("Synthetic QA Evidence Assessment");
    expect(html).toContain("Live assessment");
    expect(html).toContain("100%");
    expect(html).toContain("Digital Trust");
    expect(html).toContain("Unavailable");
  });

  it("preserves a genuine zero score and unknown coverage", async () => {
    setPortfolio();
    mocks.assessmentRead.mockResolvedValueOnce(
      liveRead("qa-framework", 0, null)
    );

    const body = await (await GET(request())).json();

    expect(body.summary.assessmentPreview.entries[0]).toMatchObject({
      state: "available",
      score: 0,
      coveragePercentage: null,
    });
  });

  it("preserves historical scores without inventing coverage", async () => {
    setPortfolio();

    mocks.assessmentRead.mockResolvedValueOnce({
      ...liveRead(),
      mode: "HISTORICAL",
      score: 65,
      applicabilityCoverage: null,
    });

    const body = await (await GET(request())).json();

    expect(body.summary.assessmentPreview.entries[0]).toMatchObject({
      state: "available",
      mode: "HISTORICAL",
      score: 65,
      coveragePercentage: null,
    });
  });

  it("withholds invalid percentage values", async () => {
    setPortfolio();

    mocks.assessmentRead.mockResolvedValueOnce(
      liveRead("qa-framework", Number.NaN, 101)
    );

    const body = await (await GET(request())).json();

    expect(body.summary.assessmentPreview.entries[0]).toMatchObject({
      score: null,
      coveragePercentage: null,
    });
  });

  it.each([
    { organizationId: "foreign-organization" },
    { frameworkId: "foreign-framework" },
    { id: "superseded-assessment" },
  ])("withholds mismatched assessment authority %j", async mismatch => {
    setPortfolio();

    const result = liveRead();

    mocks.assessmentRead.mockResolvedValueOnce({
      ...result,
      assessment: {
        ...result.assessment,
        ...mismatch,
      },
    });

    const body = await (await GET(request())).json();
    const entry = body.summary.assessmentPreview.entries[0];

    expect(entry.state).toBe("unavailable");
    expect(entry).not.toHaveProperty("score");
    expect(entry).not.toHaveProperty("assessmentTitle");
  });

  it("withholds a foreign portfolio without reading assessments", async () => {
    mocks.portfolio.mockResolvedValueOnce({
      success: true,
      organizationId: "foreign-organization",
      entries: [portfolioEntry()],
    });

    const body = await (await GET(request())).json();

    expect(body.summary.assessmentPreview.state).toBe("unavailable");
    expect(mocks.assessmentRead).not.toHaveBeenCalled();
  });

  it("preserves dashboard facts when the portfolio read fails", async () => {
    mocks.portfolio.mockRejectedValueOnce(new Error("unavailable"));

    const response = await GET(request());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.summary.documentsCount).toBe(1);
    expect(body.summary.completedTasks).toBe(2);
    expect(body.summary.assessmentPreview.state).toBe("unavailable");
  });

  it("preserves available results when another assessment fails", async () => {
    setPortfolio(["qa-framework", "second-framework"]);

    mocks.assessmentRead
      .mockResolvedValueOnce(liveRead())
      .mockRejectedValueOnce(new Error("unavailable"));

    const body = await (await GET(request())).json();

    expect(body.summary.assessmentPreview.entries[0].state).toBe("available");
    expect(body.summary.assessmentPreview.entries[1].state).toBe("unavailable");
  });

  it("limits the dashboard preview without hiding the portfolio total", async () => {
    setPortfolio(["a", "b", "c", "d", "e", "f"]);

    mocks.assessmentRead.mockImplementation(
      async (_organizationId: string, frameworkId: string) =>
        liveRead(frameworkId)
    );

    const body = await (await GET(request())).json();

    expect(body.summary.assessmentPreview.total).toBe(6);
    expect(body.summary.assessmentPreview.entries).toHaveLength(5);
    expect(mocks.assessmentRead).toHaveBeenCalledTimes(5);
  });

  it("renders corrected self-reported workflow labels", () => {
    const html = renderToStaticMarkup(
      createElement(ExecutiveWorkflowRenderer, {
        workflow: executiveWorkflowDefinitions.governance,
        completedStepIds: ["company-registration"],
      })
    );

    expect(html).toContain("Self-reported");
    expect(html).not.toContain(String.raw`\1Self-reported`);
    expect(html).not.toContain(">Trust Gain<");
  });
});
