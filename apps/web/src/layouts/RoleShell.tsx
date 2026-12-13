import { lazy, Suspense } from "react";
import { useSession } from "@/features/session/session";
import { PublicShell } from "./PublicShell";

// Lazy: only institutions' accounts ever open these shells, so the citizen app's entry stays as it was (docs/PERFORMANCE.md §1).
const WorkspaceShell = lazy(async () => ({ default: (await import("./WorkspaceLayout")).WorkspaceLayout }));
const WorkerShell = lazy(async () => ({ default: (await import("./WorkerLayout")).WorkerLayout }));

/**
 * The shell for the pages every account has (`/aktivnosti`, `/postavke`): the workspace for staff and leadership,
 * the worker app for field workers, the public app for citizens (ADR 029). Rendered behind RequireAuth.
 */
export function RoleShell() {
  const { isStaff, isLeader, isWorker } = useSession();
  if (isStaff || isLeader) {
    return (
      <Suspense fallback={null}>
        <WorkspaceShell />
      </Suspense>
    );
  }
  if (isWorker) {
    return (
      <Suspense fallback={null}>
        <WorkerShell />
      </Suspense>
    );
  }
  return <PublicShell />;
}
