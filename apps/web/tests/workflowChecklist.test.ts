import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { NextRequest } from "next/server";

import {
  deriveWorkflowChecklist,
  readWorkflowChecklist,
  saveWorkflowChecklist,
} from "@/lib/workflows/workflowChecklist";

import {
  executiveWorkflowDefinitions,
} from "@/lib/workflows/executiveWorkflowDefinitions";

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    workflowProgress: {
      upsert: mocks.upsert,
    },
    auditLog: {
      create: mocks.audit,
    },
  },
}));

vi.mock("@/lib/auth/organizationAccess", () => ({
  resolveOrganizationAccess: vi.fn(async () => ({
    authorized: true,
    context: {
      organization: { id: "qa-organization" },
      user: { email: "qa@example.invalid" },
    },
  })),
  canReadOrganizationWorkflow: vi.fn(() => true),
  canWriteOrganizationWorkflow: vi.fn(() => true),
}));

import { PUT } from "@/app/api/workflows/[workflowId]/route";

const ids = executiveWorkflowDefinitions.governance.steps
  .map((step) => step.id);

function record(stepIds: string[]) {
  return {
    success: true,
    progress: deriveWorkflowChecklist("governance", stepIds),
  };
}

function response(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status });
}

async function put(body: unknown) {
  return PUT(
    new NextRequest(
      "http://localhost/api/workflows/governance",
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    ),
    {
      params: Promise.resolve({
        workflowId: "governance",
      }),
    }
  );
}

beforeEach(() => {
  vi.clearAllMocks();

  mocks.upsert.mockImplementation(
    async ({ create }: {
      create: Record<string, unknown>;
    }) => ({
      id: "qa-workflow",
      ...create,
    })
  );

  mocks.audit.mockResolvedValue({});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Workflow checklist authority", () => {
  it.each(
    Object.values(executiveWorkflowDefinitions)
  )("calculates completion for $id", (workflow) => {
    const steps = workflow.steps.map((step) => step.id);

    expect(
      deriveWorkflowChecklist(workflow.id, [])
    ).toMatchObject({
      progress: 0,
      completed: false,
    });

    expect(
      deriveWorkflowChecklist(workflow.id, steps)
    ).toMatchObject({
      progress: 100,
      completed: true,
    });
  });

  it("calculates one Governance task as 25%", () => {
    expect(
      deriveWorkflowChecklist("governance", [ids[0]])
    ).toMatchObject({
      progress: 25,
      completed: false,
    });
  });

  it("does not count duplicate steps twice", () => {
    expect(
      deriveWorkflowChecklist("governance", [ids[0], ids[0]])
    ).toMatchObject({
      progress: 25,
      completedStepIds: [ids[0]],
    });
  });

  it.each([
    ["unknown-step"],
    [42],
    [null],
    null,
    "company-registration",
  ])("rejects invalid step input %j", (input) => {
    expect(
      deriveWorkflowChecklist("governance", input)
    ).toBeNull();
  });

  it("rejects an unknown workflow", () => {
    expect(
      deriveWorkflowChecklist("unknown", [])
    ).toBeNull();
  });

  it("ignores a fabricated 100% server request", async () => {
    const result = await put({
      completedStepIds: [ids[0]],
      progress: 100,
      completed: true,
    });

    expect(result.status).toBe(200);

    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          organizationId: "qa-organization",
          progress: 25,
          completed: false,
        }),
      })
    );

    expect(mocks.audit).toHaveBeenCalledOnce();
  });

  it("rejects unknown steps without writing records", async () => {
    const result = await put({
      completedStepIds: ["unknown-step"],
      progress: 100,
      completed: true,
    });

    expect(result.status).toBe(400);
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("loads a genuine empty server checklist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response({
        success: true,
        progress: null,
      }))
    );

    await expect(
      readWorkflowChecklist("governance")
    ).resolves.toMatchObject({
      progress: 0,
      completedStepIds: [],
    });
  });

  it("loads persisted progress without browser storage", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response(record([ids[0]])))
    );

    await expect(
      readWorkflowChecklist("governance")
    ).resolves.toMatchObject({ progress: 25 });
  });

  it("does not interpret a failed request as an empty checklist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response({}, 503))
    );

    await expect(
      readWorkflowChecklist("governance")
    ).rejects.toThrow();
  });

  it("returns progress only after a confirmed server save", async () => {
    const fetchMock = vi.fn(
      async () => response(record([ids[0]]))
    );

    vi.stubGlobal("fetch", fetchMock);

    await expect(
      saveWorkflowChecklist("governance", [ids[0]])
    ).resolves.toMatchObject({ progress: 25 });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/workflows/governance",
      expect.objectContaining({ method: "PUT" })
    );
  });

  it("rejects inconsistent stored percentages", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response({
        success: true,
        progress: {
          ...deriveWorkflowChecklist(
            "governance",
            [ids[0]]
          ),
          progress: 100,
          completed: true,
        },
      }))
    );

    await expect(
      readWorkflowChecklist("governance")
    ).rejects.toThrow();
  });
});
