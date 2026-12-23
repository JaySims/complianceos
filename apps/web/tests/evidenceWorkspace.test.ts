import { describe, expect, it, vi } from "vitest";
import { sendEvidenceMutation } from "@/lib/compliance/evidenceWorkspaceClient";

function response(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Evidence workspace mutation outcomes", () => {
  it("recognises a confirmed save", async () => {
    const request = vi.fn().mockResolvedValue(
      response({ success: true, recalculated: true }, 201)
    );

    const result = await sendEvidenceMutation(
      "/api/compliance/evidence",
      { documentId: "qa-document" },
      request
    );

    expect(result.kind).toBe("SAVED");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("does not automatically repeat a committed mutation", async () => {
    const request = vi.fn().mockResolvedValue(
      response({ success: false, mutationCommitted: true }, 503)
    );

    const result = await sendEvidenceMutation(
      "/api/compliance/evidence", {}, request
    );

    expect(result.kind).toBe("REFRESH_REQUIRED");
    expect(result.message).toContain("Do not resubmit");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("preserves explicit domain rejection", async () => {
    const request = vi.fn().mockResolvedValue(
      response({ success: false, mutationCommitted: false }, 409)
    );

    expect((await sendEvidenceMutation(
      "/api/compliance/evidence", {}, request
    )).kind).toBe("REJECTED");
  });

  it("refreshes after an uncertain network failure", async () => {
    const request = vi.fn().mockRejectedValue(new Error("Network interrupted"));

    const result = await sendEvidenceMutation(
      "/api/compliance/evidence", {}, request
    );

    expect(result.kind).toBe("REFRESH_REQUIRED");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("does not retry an ambiguous server error", async () => {
    const request = vi.fn().mockResolvedValue(
      response({ success: false }, 500)
    );

    expect((await sendEvidenceMutation(
      "/api/compliance/evidence", {}, request
    )).kind).toBe("REFRESH_REQUIRED");

    expect(request).toHaveBeenCalledTimes(1);
  });
});
