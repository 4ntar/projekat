import { Navigate, Outlet, useLocation } from "react-router";
import { homePathFor } from "@/features/cities/city-preference";
import { useSession } from "@/features/session/session";

/** Sign-in pages are for guests; signed-in people go home (or to `?next=`). */
export function GuestOnly() {
  const { user, isPending } = useSession();
  if (isPending) return null;
  if (user) return <Navigate to={homePathFor(user)} replace />;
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
