import { describe, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";

import WorkspacePage from "@/app/workspace/page";
import ExecutivePage from "@/app/executive/page";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

describe("Authoritative executive entry points", () => {
  it("redirects the legacy workspace to the authenticated dashboard", () => {
    vi.mocked(redirect).mockClear();

    WorkspacePage();

    expect(redirect).toHaveBeenCalledExactlyOnceWith(
      "/dashboard"
    );
  });

  it("redirects the legacy executive page to the authenticated dashboard", () => {
    vi.mocked(redirect).mockClear();

    ExecutivePage();

    expect(redirect).toHaveBeenCalledExactlyOnceWith(
      "/dashboard"
    );
  });
});
