import { useEffect, useRef, useState } from "react";
import { Navigate, Outlet, ScrollRestoration, useLocation } from "react-router";
import { FIRST_PASSWORD_PATH, useSession } from "@/features/session/session";

/** What an account may open before its first password (ADR 030): the step itself and the terms it accepts there. */
const OPEN_BEFORE_FIRST_PASSWORD = new Set([FIRST_PASSWORD_PATH, "/uslovi-koristenja", "/privatnost"]);

/**
 * Announces route changes to screen readers and moves focus to <main> after client-side
 * navigation, mirroring a full page load for assistive technology.
 */
function RouteAnnouncer() {
  const location = useLocation();
  const [message, setMessage] = useState("");
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = window.setTimeout(() => {
      setMessage(document.title);
      const main = document.getElementById("main");
      if (main && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(id);
  }, [location.pathname]);
  return (
    <div className="sr-only" aria-live="assertive" aria-atomic="true">
      {message}
    </div>
  );
}

export function RootLayout() {
  const { user } = useSession();
  const { pathname } = useLocation();
  // An account its institution made does nothing else until it has its own password (the API refuses it anyway).
  if (user?.mustChangePassword && !OPEN_BEFORE_FIRST_PASSWORD.has(pathname)) return <Navigate to={FIRST_PASSWORD_PATH} replace />;
  return (
    <>
      <Outlet />
      <RouteAnnouncer />
      <ScrollRestoration />
    </>
  );
}
