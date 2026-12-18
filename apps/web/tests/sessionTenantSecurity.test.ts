import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  verifyToken: vi.fn(),
  userFindUnique: vi.fn(),
  membershipFindUnique: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: mocks.cookies,
}));

vi.mock("@/lib/jwt", () => ({
  verifyToken: mocks.verifyToken,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.userFindUnique },
    organizationMember: {
      findUnique: mocks.membershipFindUnique,
    },
  },
}));

import {
  getCurrentUser,
  getCurrentUserId,
  getCurrentOrganizationId,
} from "@/lib/session";

const user = {
  id: "user-alpha",
  email: "alpha@example.invalid",
  role: "USER",
  organizationId: "org-alpha",
};

beforeEach(() => {
  vi.resetAllMocks();

  mocks.cookies.mockResolvedValue({
    get: () => ({ value: "synthetic-token" }),
  });

  mocks.verifyToken.mockReturnValue({
    id: user.id,
    email: user.email,
    organizationId: "org-beta",
    role: "ADMIN",
  });

  mocks.userFindUnique.mockResolvedValue(user);

  mocks.membershipFindUnique.mockResolvedValue({
    active: true,
  });
});

describe("Server session tenant security", () => {
  it("rejects a missing session cookie", async () => {
    mocks.cookies.mockResolvedValue({
      get: () => undefined,
    });

    expect(await getCurrentUser()).toBeNull();
    expect(mocks.userFindUnique).not.toHaveBeenCalled();
  });

  it("rejects an invalid JWT", async () => {
    mocks.verifyToken.mockImplementation(() => {
      throw new Error("Invalid token");
    });

    expect(await getCurrentUser()).toBeNull();
    expect(mocks.userFindUnique).not.toHaveBeenCalled();
  });

  it("rejects an invalid identity", async () => {
    mocks.verifyToken.mockReturnValue({
      id: 123,
      email: user.email,
    });

    expect(await getCurrentUser()).toBeNull();
    expect(mocks.userFindUnique).not.toHaveBeenCalled();
  });

  it("rejects a deleted user", async () => {
    mocks.userFindUnique.mockResolvedValue(null);

    expect(await getCurrentUser()).toBeNull();
    expect(mocks.membershipFindUnique)
      .not.toHaveBeenCalled();
  });

  it("rejects a user without a primary organisation", async () => {
    mocks.userFindUnique.mockResolvedValue({
      ...user,
      organizationId: null,
    });

    expect(await getCurrentUser()).toBeNull();
    expect(mocks.membershipFindUnique)
      .not.toHaveBeenCalled();
  });

  it("rejects a missing organisation membership", async () => {
    mocks.membershipFindUnique.mockResolvedValue(null);

    expect(await getCurrentUser()).toBeNull();
  });

  it("rejects an inactive organisation membership", async () => {
    mocks.membershipFindUnique.mockResolvedValue({
      active: false,
    });

    expect(await getCurrentUser()).toBeNull();
  });

  it("accepts an active membership using database authority", async () => {
    expect(await getCurrentUser()).toEqual(user);

    expect(mocks.membershipFindUnique)
      .toHaveBeenCalledWith({
        where: {
          userId_organizationId: {
            userId: "user-alpha",
            organizationId: "org-alpha",
          },
        },
        select: { active: true },
      });
  });

  it("protects both compatibility helpers", async () => {
    mocks.membershipFindUnique.mockResolvedValue({
      active: false,
    });

    expect(await getCurrentUserId()).toBeNull();
    expect(await getCurrentOrganizationId()).toBeNull();
  });

  it("returns authoritative identifiers for active membership", async () => {
    expect(await getCurrentUserId()).toBe("user-alpha");

    expect(await getCurrentOrganizationId())
      .toBe("org-alpha");
  });
});
