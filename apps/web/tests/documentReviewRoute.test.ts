import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  tx,
  transactionMock,
  accessMock,
  recalculateMock,
  listMock,
} = vi.hoisted(() => ({
  tx: {
    document: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
  transactionMock: vi.fn(),
  accessMock: vi.fn(),
  recalculateMock: vi.fn(),
  listMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: transactionMock,
    document: { findMany: listMock },
  },
}));

vi.mock("@/lib/auth/organizationAccess", () => ({
  resolveOrganizationAccess: accessMock,
  canReadOrganizationWorkflow: () => true,
}));

vi.mock("@/lib/compliance/complianceRecalculationOrchestrator", () => ({
  recalculateDocumentCompliance: recalculateMock,
}));

import { POST } from "@/app/api/documents/[id]/decision/route";
import { GET as listDocuments } from "@/app/api/documents/route";

const context = {
  user: { id: "reviewer-1", email: "qa@example.invalid" },
  organization: { id: "org-1" },
  membership: { role: "OWNER" },
};

const document = {
  id: "document-1",
  status: "PENDING",
  verified: false,
  verifiedAt: null,
  verifiedById: null,
  expiresAt: null,
  updatedAt: new Date("2025-01-01"),
};

function request(
  body: unknown = { decision: "VERIFIED" },
  id = "document-1",
  headers: Record<string, string> = {}
) {
  return POST(
    new NextRequest(
      `http://localhost:3000/api/documents/${id}/decision`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify(body),
      }
    ),
    { params: Promise.resolve({ id }) }
  );
}

describe("Document review boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    accessMock.mockResolvedValue({
      authorized: true,
      context,
    });

    transactionMock.mockImplementation(
      async callback => callback(tx)
    );

    tx.document.findFirst.mockResolvedValue(document);
    tx.document.updateMany.mockResolvedValue({ count: 1 });
    tx.auditLog.create.mockResolvedValue({ id: "audit-1" });
    recalculateMock.mockResolvedValue({ success: true });
  });


  it.each([
    { role: "OWNER", allowed: true },
    { role: "ADMIN", allowed: true },
    { role: "AUDITOR", allowed: true },
    { role: "MANAGER", allowed: false },
    { role: "MEMBER", allowed: false },
  ])("advertises document review capability for $role", async ({
    role,
    allowed,
  }) => {
    accessMock.mockResolvedValue({
      authorized: true,
      context: {
        ...context,
        membership: { role },
      },
    });

    listMock.mockResolvedValue([]);

    const response = await listDocuments(
      new NextRequest("http://localhost:3000/api/documents")
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      documents: [],
      canReviewDocuments: allowed,
    });
  });

  it("rejects unauthenticated requests", async () => {
    accessMock.mockResolvedValue({ authorized: false });
    expect((await request()).status).toBe(401);
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it.each(["MEMBER", "MANAGER"])(
    "rejects the non-reviewer role %s",
    async role => {
      accessMock.mockResolvedValue({
        authorized: true,
        context: {
          ...context,
          membership: { role },
        },
      });

      expect((await request()).status).toBe(403);
      expect(transactionMock).not.toHaveBeenCalled();
    }
  );

  it.each([
    {},
    { decision: "PENDING" },
    { decision: "EXPIRED" },
    { decision: "VERIFIED", verifiedById: "fake" },
    { decision: "VERIFIED", organizationId: "foreign" },
  ])("rejects invalid decision input %j", async body => {
    expect((await request(body)).status).toBe(400);
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("rejects non-JSON requests", async () => {
    const response = await request(
      { decision: "VERIFIED" },
      "document-1",
      { "Content-Type": "text/plain" }
    );

    expect(response.status).toBe(415);
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("rejects cross-origin decisions", async () => {
    const response = await request(
      { decision: "VERIFIED" },
      "document-1",
      { Origin: "https://example.invalid" }
    );

    expect(response.status).toBe(403);
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("returns a private 404 for a document outside tenant scope", async () => {
    tx.document.findFirst.mockResolvedValue(null);

    const response = await request();

    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control"))
      .toBe("private, no-store, max-age=0");

    expect(tx.document.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "document-1",
          organizationId: "org-1",
        },
      })
    );

    expect(tx.document.updateMany).not.toHaveBeenCalled();
    expect(recalculateMock).not.toHaveBeenCalled();
  });

  it("verifies a document and records trusted reviewer identity", async () => {
    const response = await request();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      status: "VERIFIED",
      changed: true,
      recalculated: true,
    });

    expect(tx.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "document-1",
          organizationId: "org-1",
          status: "PENDING",
          updatedAt: document.updatedAt,
        }),
        data: {
          status: "VERIFIED",
          verified: true,
          verifiedAt: expect.any(Date),
          verifiedById: "reviewer-1",
        },
      })
    );

    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: "DOCUMENT_VERIFIED",
        entity: "Document",
        entityId: "document-1",
        userEmail: "qa@example.invalid",
      },
    });

    expect(recalculateMock).toHaveBeenCalledWith(
      "org-1", "document-1", expect.any(Date)
    );

    expect(tx.auditLog.create.mock.invocationCallOrder[0])
      .toBeLessThan(recalculateMock.mock.invocationCallOrder[0]);
  });

  it.each(["ADMIN", "AUDITOR"])(
    "allows authorised reviewer role %s",
    async role => {
      accessMock.mockResolvedValue({
        authorized: true,
        context: {
          ...context,
          membership: { role },
        },
      });

      expect((await request()).status).toBe(200);
    }
  );

  it("rejects a pending document without setting verification fields", async () => {
    expect(
      (await request({ decision: "REJECTED" })).status
    ).toBe(200);

    expect(tx.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          status: "REJECTED",
          verified: false,
          verifiedAt: null,
          verifiedById: null,
        },
      })
    );

    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: "DOCUMENT_REJECTED",
        entity: "Document",
        entityId: "document-1",
        userEmail: "qa@example.invalid",
      },
    });

    expect(recalculateMock).toHaveBeenCalledTimes(1);
  });

  it("does not verify expired documents", async () => {
    tx.document.findFirst.mockResolvedValue({
      ...document,
      expiresAt: new Date("2000-01-01"),
    });

    expect((await request()).status).toBe(409);
    expect(tx.document.updateMany).not.toHaveBeenCalled();
  });

  it("prevents an opposite decision on a reviewed document", async () => {
    tx.document.findFirst.mockResolvedValue({
      ...document,
      status: "REJECTED",
    });

    expect((await request()).status).toBe(409);
    expect(tx.document.updateMany).not.toHaveBeenCalled();
  });

  it("does not overwrite a concurrent document review", async () => {
    tx.document.updateMany.mockResolvedValue({ count: 0 });

    expect((await request()).status).toBe(409);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
    expect(recalculateMock).not.toHaveBeenCalled();
  });

  it("does not recalculate when the audit transaction fails", async () => {
    tx.auditLog.create.mockRejectedValue(new Error("Audit failure"));

    expect((await request()).status).toBe(500);
    expect(recalculateMock).not.toHaveBeenCalled();
  });

  it("reports committed review and failed recalculation separately", async () => {
    recalculateMock.mockResolvedValue({ success: false });

    const response = await request();

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      success: false,
      decisionRecorded: true,
      recalculated: false,
    });
  });

  it("permits recalculation retry without rewriting a recorded review", async () => {
    tx.document.findFirst.mockResolvedValue({
      ...document,
      status: "VERIFIED",
      verified: true,
      verifiedAt: new Date("2025-01-01"),
      verifiedById: "reviewer-1",
    });

    const response = await request();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      changed: false,
      recalculated: true,
    });

    expect(tx.document.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
    expect(recalculateMock).toHaveBeenCalledTimes(1);
  });
});
