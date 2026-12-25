import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  canReadOrganizationWorkflow,
  resolveOrganizationAccess,
} from "@/lib/auth/organizationAccess";

export type WorkspaceIdentity = {
  viewerName: string;
  organizationName: string;
  membershipRole: string;
};

/**
 * Derive display identity from the same active membership authority as APIs.
 * The optional expected identity preserves the legacy workspace session gate.
 * Never send tokens, identifiers, or user email to the shell.
 */
export async function getWorkspaceIdentity(
  expected?: { id: string; organizationId: string }
): Promise<WorkspaceIdentity> {
  const access = await resolveOrganizationAccess({
    cookies: await cookies(),
  });

  if (!access.authorized || !canReadOrganizationWorkflow(access.context)) {
    redirect("/login");
  }

  const { user, organization, membership } = access.context;

  if (expected && (
    user.id !== expected.id ||
    organization.id !== expected.organizationId
  )) {
    redirect("/login");
  }

  return {
    viewerName: user.fullName,
    organizationName: organization.name,
    membershipRole: membership.role,
  };
}
