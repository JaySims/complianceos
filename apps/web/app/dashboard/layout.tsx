import {
  ExecutiveStateProvider,
} from "@/contexts/ExecutiveStateContext";
import SpatialWorkspace from "@/components/workspace/SpatialWorkspace";
import { getWorkspaceIdentity } from "@/lib/workspace/workspaceIdentity";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const identity = await getWorkspaceIdentity();

  return (
    <ExecutiveStateProvider>
      <SpatialWorkspace identity={identity}>
        {children}
      </SpatialWorkspace>
    </ExecutiveStateProvider>
  );
}
