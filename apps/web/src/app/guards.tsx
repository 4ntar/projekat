import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";
import { safeNext } from "@/features/auth/auth-api";
import { homePathFor } from "@/features/cities/city-preference";
import { useSession } from "@/features/session/session";

/** Sign-in pages are for guests; signed-in people go to `?next=` (same-site only) or home. */
export function GuestOnly() {
  const { user, isPending } = useSession();
  const [params] = useSearchParams();
  if (isPending) return null;
  if (user) return <Navigate to={safeNext(params.get("next")) ?? homePathFor(user)} replace />;
  return <Outlet />;
}

/** Pages that need an account send guests to sign in and back again afterwards. */
export function RequireAuth() {
  const { user, isPending } = useSession();
  const location = useLocation();
  if (isPending) return null;
  if (!user) return <Navigate to={`/prijavi-se?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <Outlet />;
}

/** Workspace pages: staff only (memberships granted by a Super Admin). Others see a clear 403 page. */
export function RequireStaff() {
  const { user, isStaff, isPending } = useSession();
  const location = useLocation();
  if (isPending) return null;
  if (!user) return <Navigate to={`/prijavi-se?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (!isStaff) return <Navigate to="/zabranjen-pristup" replace />;
  return <Outlet />;
}

/** The field worker's own pages: a worker membership, which an admin of the institution grants by invitation (ADR 026). */
export function RequireWorker() {
  const { user, isWorker, isPending } = useSession();
  const location = useLocation();
  if (isPending) return null;
  if (!user) return <Navigate to={`/prijavi-se?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (!isWorker) return <Navigate to="/zabranjen-pristup" replace />;
  return <Outlet />;
}

/** Moderation pages: moderators and Super Admins. */
export function RequireModerator() {
  const { user, isModerator, isPending } = useSession();
  const location = useLocation();
  if (isPending) return null;
  if (!user) return <Navigate to={`/prijavi-se?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (!isModerator) return <Navigate to="/zabranjen-pristup" replace />;
  return <Outlet />;
}

/** Super Admin area. */
export function RequireSuperAdmin() {
  const { user, isSuperAdmin, isPending } = useSession();
  const location = useLocation();
  if (isPending) return null;
  if (!user) return <Navigate to={`/prijavi-se?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (!isSuperAdmin) return <Navigate to="/zabranjen-pristup" replace />;
  return <Outlet />;
}
