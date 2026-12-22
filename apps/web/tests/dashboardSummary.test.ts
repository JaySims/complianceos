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

import { GET } from "@/app/api/dashboard/route";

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
    },
  });

  mocks.canRead.mockReturnValue(true);

  mocks.organization.mockResolvedValue({
    name: "QA Organisation",
    _count: {
      documents: 1,
      assessments: 0,
    },
  });

  mocks.workflows.mockResolvedValue([record]);
});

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
    expect(
      response.headers.get("cache-control")
    ).toContain("no-store");
  });

  it("rejects users without read authority", async () => {
    mocks.canRead.mockReturnValueOnce(false);

    const response = await GET(request());

    expect(response.status).toBe(403);
    expect(mocks.organization).not.toHaveBeenCalled();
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
      summary: buildDashboardSummary(input),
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
