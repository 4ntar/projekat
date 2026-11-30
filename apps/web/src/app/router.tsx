import { createBrowserRouter, type RouteObject } from "react-router";
import { AuthLayout } from "@/layouts/AuthLayout";
import { PublicShell } from "@/layouts/PublicShell";
import { AccessDeniedPage, NotFoundPage, RouteErrorBoundary } from "@/features/system/SystemPages";
import { GuestOnly, RequireAuth } from "./guards";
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
      // First screen for guests: the animated walkthrough (owner's brief), outside the app shell.
      { index: true, lazy: () => import("@/features/onboarding/OnboardingPage") },
      {
        path: "o-platformi",
        lazy: async () => ({ Component: (await import("@/features/onboarding/OnboardingPage")).AboutComponent }),
      },
      {
        element: <PublicShell fullBleed />,
        children: [{ path: ":citySlug/mapa", lazy: () => import("@/features/map/MapPage") }],
      },
      {
        element: <PublicShell />,
        children: [
          { path: "zabranjen-pristup", element: <AccessDeniedPage /> },
          { path: "gradovi", lazy: () => import("@/features/cities/CityPickerPage") },
          { path: "korisnici/:userId", lazy: () => import("@/features/account/PublicProfilePage") },
          { path: "uslovi-koristenja", lazy: async () => ({ Component: (await import("@/features/legal/LegalPages")).TermsComponent }) },
          { path: "privatnost", lazy: async () => ({ Component: (await import("@/features/legal/LegalPages")).PrivacyComponent }) },
          {
            element: <RequireAuth />,
            children: [
              { path: "profil", lazy: () => import("@/features/account/ProfilePage") },
              { path: "postavke", lazy: () => import("@/features/account/SettingsPage") },
            ],
          },
          { path: "prijave/:number", lazy: () => import("@/features/reports/ReportDetailPage") },
          { path: ":citySlug", lazy: () => import("@/features/home/CityHomePage") },
          { path: ":citySlug/prijave", lazy: () => import("@/features/reports/FeedPage") },
          { path: ":citySlug/rijeseno", lazy: async () => ({ Component: (await import("@/features/reports/FeedPage")).ResolvedComponent }) },
          ...devRoutes,
          { path: "*", element: <NotFoundPage /> },
        ],
      },
      // Focused, full-screen flow (no app chrome), like a lesson in Duolingo.
      {
        element: <RequireAuth />,
        children: [{ path: "prijavi", lazy: () => import("@/features/report-wizard/WizardPage") }],
      },
      {
        element: <AuthLayout />,
        children: [
          {
            element: <GuestOnly />,
            children: [
              { path: "prijavi-se", lazy: () => import("@/features/auth/LoginPage") },
              { path: "registracija", lazy: () => import("@/features/auth/RegisterPage") },
              { path: "zaboravljena-lozinka", lazy: () => import("@/features/auth/ForgotPasswordPage") },
            ],
          },
          { path: "nova-lozinka", lazy: () => import("@/features/auth/ResetPasswordPage") },
          { path: "potvrda-emaila", lazy: () => import("@/features/auth/VerifyEmailPage") },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
