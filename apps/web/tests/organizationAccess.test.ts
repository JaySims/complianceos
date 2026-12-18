import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  OrganizationMemberRole,
  UserRole,
} from "@prisma/client";

const mocks = vi.hoisted(() => ({
  verifyToken: vi.fn(),
  userFindUnique: vi.fn(),
  membershipFindUnique: vi.fn(),
  membershipFindMany: vi.fn(),
}));

vi.mock("@/lib/jwt", () => ({
  verifyToken: mocks.verifyToken,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.userFindUnique },
    organizationMember: {
      findUnique: mocks.membershipFindUnique,
      findMany: mocks.membershipFindMany,
    },
  },
}));

import {
  resolveOrganizationAccess,
  canReadOrganizationWorkflow,
  canWriteOrganizationWorkflow,
  canManageOrganization,
  type OrganizationAccessContext,
} from "@/lib/auth/organizationAccess";

const user = {
  id: "user-alpha",
  email: "alpha@example.invalid",
  fullName: "QA Alpha",
  role: UserRole.USER,
  organizationId: "org-alpha",
};

const membership = {
  id: "membership-alpha",
  role: OrganizationMemberRole.OWNER,
  active: true,
  organization: {
    id: "org-alpha",
    name: "QA Alpha",
  },
};

function request(authenticated = true) {
  return new NextRequest(
    "https://example.invalid/api/documents",
    {
      headers: authenticated
        ? { cookie: "token=synthetic-token" }
        : {},
    }
  );
}

beforeEach(() => {
  vi.resetAllMocks();

  mocks.verifyToken.mockReturnValue({
    id: user.id,
    email: user.email,
    organizationId: "org-beta",
    role: "ADMIN",
  });

  mocks.userFindUnique.mockResolvedValue(user);
  mocks.membershipFindUnique.mockResolvedValue(membership);
  mocks.membershipFindMany.mockResolvedValue([membership]);
});

describe("Organisation access authority", () => {
  it("rejects missing authentication", async () => {
    expect(await resolveOrganizationAccess(request(false)))
      .toEqual({
        authorized: false,
        reason: "MISSING_TOKEN",
      });
  });

  it("rejects invalid authentication", async () => {
    mocks.verifyToken.mockImplementation(() => {
      throw new Error("Invalid token");
    });

    expect(await resolveOrganizationAccess(request()))
      .toEqual({
        authorized: false,
        reason: "INVALID_TOKEN",
      });
  });

  it("rejects invalid identity", async () => {
    mocks.verifyToken.mockReturnValue({ id: "" });

    expect(await resolveOrganizationAccess(request()))
      .toEqual({
        authorized: false,
        reason: "INVALID_IDENTITY",
      });
  });

  it("rejects a missing user", async () => {
    mocks.userFindUnique.mockResolvedValue(null);

    expect(await resolveOrganizationAccess(request()))
      .toEqual({
        authorized: false,
        reason: "USER_NOT_FOUND",
      });
  });

  it("ignores foreign organisation and role claims", async () => {
    const result = await resolveOrganizationAccess(request());

    expect(result).toMatchObject({
      authorized: true,
      context: {
        user: {
          id: "user-alpha",
          role: UserRole.USER,
        },
        organization: {
          id: "org-alpha",
        },
        membership: {
          role: OrganizationMemberRole.OWNER,
          active: true,
        },
      },
    });

    expect(mocks.membershipFindUnique)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId_organizationId: {
              userId: "user-alpha",
              organizationId: "org-alpha",
            },
          },
        })
      );
  });

  it("rejects missing primary membership without fallback", async () => {
    mocks.membershipFindUnique.mockResolvedValue(null);

    expect(await resolveOrganizationAccess(request()))
      .toEqual({
        authorized: false,
        reason: "NO_ACTIVE_MEMBERSHIP",
      });

    expect(mocks.membershipFindMany).not.toHaveBeenCalled();
  });

  it("rejects inactive primary membership without fallback", async () => {
    mocks.membershipFindUnique.mockResolvedValue({
      ...membership,
      active: false,
    });

    expect(await resolveOrganizationAccess(request()))
      .toEqual({
        authorized: false,
        reason: "NO_ACTIVE_MEMBERSHIP",
      });

    expect(mocks.membershipFindMany).not.toHaveBeenCalled();
  });

  it("rejects missing organisation relationship", async () => {
    mocks.membershipFindUnique.mockResolvedValue({
      ...membership,
      organization: null,
    });

    expect(await resolveOrganizationAccess(request()))
      .toEqual({
        authorized: false,
        reason: "ORGANIZATION_NOT_FOUND",
      });
  });

  it("allows exactly one active compatibility membership", async () => {
    mocks.userFindUnique.mockResolvedValue({
      ...user,
      organizationId: null,
    });

    expect(await resolveOrganizationAccess(request()))
      .toMatchObject({
        authorized: true,
        context: {
          organization: { id: "org-alpha" },
        },
      });

    expect(mocks.membershipFindMany)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: "user-alpha",
            active: true,
          },
          take: 2,
        })
      );
  });

  it("rejects zero compatibility memberships", async () => {
    mocks.userFindUnique.mockResolvedValue({
      ...user,
      organizationId: null,
    });

    mocks.membershipFindMany.mockResolvedValue([]);

    expect(await resolveOrganizationAccess(request()))
      .toEqual({
        authorized: false,
        reason: "NO_ACTIVE_MEMBERSHIP",
      });
  });

  it("rejects ambiguous compatibility memberships", async () => {
    mocks.userFindUnique.mockResolvedValue({
      ...user,
      organizationId: null,
    });

    mocks.membershipFindMany.mockResolvedValue([
      membership,
      {
        ...membership,
        id: "membership-beta",
        organization: {
          id: "org-beta",
          name: "QA Beta",
        },
      },
    ]);

    expect(await resolveOrganizationAccess(request()))
      .toEqual({
        authorized: false,
        reason: "NO_ACTIVE_MEMBERSHIP",
      });
  });
});

describe("Organisation role permissions", () => {
  const cases = [
    [OrganizationMemberRole.OWNER, true, true, true],
    [OrganizationMemberRole.ADMIN, true, true, true],
    [OrganizationMemberRole.MANAGER, true, true, false],
    [OrganizationMemberRole.MEMBER, true, true, false],
    [OrganizationMemberRole.AUDITOR, true, false, false],
  ] as const;

  it.each(cases)(
    "%s enforces the defined permission policy",
    (role, read, write, manage) => {
      const context: OrganizationAccessContext = {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        },
        organization: membership.organization,
        membership: {
          id: membership.id,
          role,
          active: true,
        },
      };

      expect(canReadOrganizationWorkflow(context)).toBe(read);
      expect(canWriteOrganizationWorkflow(context)).toBe(write);
      expect(canManageOrganization(context)).toBe(manage);
    }
  );
});
