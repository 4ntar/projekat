import { createBrowserRouter, type RouteObject } from "react-router";
import { AuthLayout } from "@/layouts/AuthLayout";
import { PublicShell } from "@/layouts/PublicShell";
import { AccessDeniedPage, NotFoundPage, RouteErrorBoundary } from "@/features/system/SystemPages";
import { RootLayout } from "./RootLayout";

// Route modules export `Component` and are code-split per page (spec §29 route-based splitting).
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [{ path: "dev/ui", lazy: () => import("@/features/dev/UiGalleryPage") }]
  : [];

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        element: <PublicShell />,
        children: [
          { index: true, lazy: () => import("@/features/home/LandingPage") },
          { path: "o-platformi", lazy: () => import("@/features/home/LandingPage") },
          { path: "zabranjen-pristup", element: <AccessDeniedPage /> },
          ...devRoutes,
          { path: "*", element: <NotFoundPage /> },
        ],
      },
      {
        element: <AuthLayout />,
        children: [],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
