import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import SpatialWorkspace from "@/components/workspace/SpatialWorkspace";
import { getWorkspaceIdentity } from "@/lib/workspace/workspaceIdentity";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const identity = await getWorkspaceIdentity(user);

  return <SpatialWorkspace identity={identity}>{children}</SpatialWorkspace>;
}
