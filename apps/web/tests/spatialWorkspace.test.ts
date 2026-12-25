import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cookies } from "next/headers";
import { redirect, usePathname } from "next/navigation";
import {
  canReadOrganizationWorkflow,
  resolveOrganizationAccess,
  type OrganizationAccessResult,
} from "@/lib/auth/organizationAccess";
import { getWorkspaceIdentity } from "@/lib/workspace/workspaceIdentity";
import SpatialWorkspace, {
  requestWorkspaceSignOut,
  workspaceRouteLabel,
} from "@/components/workspace/SpatialWorkspace";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  usePathname: vi.fn(),
}));
vi.mock("@/lib/auth/organizationAccess", () => ({
  canReadOrganizationWorkflow: vi.fn(),
  resolveOrganizationAccess: vi.fn(),
}));

const access: Extract<OrganizationAccessResult, { authorized: true }> = {
  authorized: true,
  context: {
    user: { id: "user-test", email: "private@example.invalid", fullName: "QA Member", role: "USER" },
    organization: { id: "org-test", name: "QA Organisation" },
    membership: { id: "membership-test", role: "AUDITOR", active: true },
  },
};

const identity = {
  viewerName: "QA Member",
  organizationName: "QA Organisation",
  membershipRole: "AUDITOR",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(redirect).mockImplementation(() => {
    throw new Error("REDIRECT");
  });
  vi.mocked(resolveOrganizationAccess).mockResolvedValue(access);
  vi.mocked(canReadOrganizationWorkflow).mockReturnValue(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Spatial workspace identity", () => {
  it("uses the canonical server authority and only exposes display identity", async () => {
    const cookieStore = { get: vi.fn() } as unknown as Awaited<ReturnType<typeof cookies>>;
    vi.mocked(cookies).mockResolvedValue(cookieStore);

    expect(await getWorkspaceIdentity()).toEqual(identity);
    expect(resolveOrganizationAccess).toHaveBeenCalledExactlyOnceWith({
      cookies: cookieStore,
    });
    expect(canReadOrganizationWorkflow).toHaveBeenCalledWith(access.context);
  });

  it("redirects when the session has no authorized organisation", async () => {
    vi.mocked(resolveOrganizationAccess).mockResolvedValue({
      authorized: false,
      reason: "NO_ACTIVE_MEMBERSHIP",
    });

    await expect(getWorkspaceIdentity()).rejects.toThrow("REDIRECT");
    expect(redirect).toHaveBeenCalledExactlyOnceWith("/login");
  });

  it("redirects when membership cannot read the workspace", async () => {
    vi.mocked(canReadOrganizationWorkflow).mockReturnValue(false);

    await expect(getWorkspaceIdentity()).rejects.toThrow("REDIRECT");
    expect(redirect).toHaveBeenCalledExactlyOnceWith("/login");
  });

  it("preserves the existing primary organisation boundary", async () => {
    await expect(getWorkspaceIdentity({
      id: "user-test",
      organizationId: "different-org",
    })).rejects.toThrow("REDIRECT");
    expect(redirect).toHaveBeenCalledExactlyOnceWith("/login");
  });

  it("does not accept a mismatched legacy user", async () => {
    await expect(getWorkspaceIdentity({
      id: "different-user",
      organizationId: "org-test",
    })).rejects.toThrow("REDIRECT");
    expect(redirect).toHaveBeenCalledExactlyOnceWith("/login");
  });
});

describe("Spatial workspace navigation", () => {
  it("renders actual identity, established destinations and exactly one active route", () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard/documents");

    const markup = renderToStaticMarkup(React.createElement(
      SpatialWorkspace,
      { identity, children: React.createElement("main", null, "Existing module") }
    ));

    for (const href of [
      "/dashboard",
      "/dashboard/documents",
      "/workspace/compliance",
      "/workspace/governance",
      "/workspace/funding",
      "/workspace/procurement",
    ]) {
      expect(markup).toContain(`href="${href}"`);
    }

    expect(markup).toContain('data-collapsed="true"');
    expect(markup).toContain('aria-label="Expand sidebar"');
    expect(markup).toContain('spatial-nav-caption');
    expect(markup).toContain(">Overview<");
    expect(markup).toContain(">Vault<");
    expect(markup).toContain('aria-label="Compliance &amp; evidence"');

    expect(markup).toContain("QA Organisation");
    expect(markup).toContain("QA Member");
    expect(markup).toContain("Auditor");
    expect(markup).toContain("Existing module");
    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).toMatch(/href="\/dashboard\/documents"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/dashboard\/documents"/);
    expect(markup).toContain('aria-label="Sign out"');
    expect(markup).not.toContain("private@example.invalid");
    expect(markup).not.toContain("org-test");
  });

  it("uses exact destinations rather than dashboard prefix matching", () => {
    expect(workspaceRouteLabel("/dashboard")).toBe("Executive overview");
    expect(workspaceRouteLabel("/dashboard/documents")).toBe("Document vault");
    expect(workspaceRouteLabel("/workspace/compliance")).toBe("Compliance & evidence");
    expect(workspaceRouteLabel("/unknown")).toBe("Workspace");
  });
});

describe("Spatial workspace sign out", () => {
  it("uses the existing private POST logout contract", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
    vi.stubGlobal("fetch", request);

    await expect(requestWorkspaceSignOut()).resolves.toBeUndefined();
    expect(request).toHaveBeenCalledExactlyOnceWith("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
    });
  });

  it.each([
    { ok: false, success: true },
    { ok: true, success: false },
  ])("rejects failed logout responses: %j", async ({ ok, success }) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok,
      json: async () => ({ success }),
    }));

    await expect(requestWorkspaceSignOut()).rejects.toThrow("Sign out failed");
  });
});
