import { createBrowserRouter, type RouteObject } from "react-router";
import { AuthLayout } from "@/layouts/AuthLayout";
import { PublicShell } from "@/layouts/PublicShell";
import { WorkspaceLayout } from "@/layouts/WorkspaceLayout";
import { AccessDeniedPage, NotFoundPage, RouteErrorBoundary } from "@/features/system/SystemPages";
import { GuestOnly, RequireAuth, RequireModerator, RequireStaff, RequireSuperAdmin } from "./guards";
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
          { path: "izvori-podataka", lazy: async () => ({ Component: (await import("@/features/news/NewsPage")).DataSourcesComponent }) },
          {
            element: <RequireAuth />,
            children: [
              { path: "profil", lazy: () => import("@/features/account/ProfilePage") },
              { path: "moje-prijave", lazy: () => import("@/features/account/MyReportsPage") },
              { path: "aktivnosti", lazy: () => import("@/features/notifications/NotificationsPage") },
              { path: "postavke", lazy: () => import("@/features/account/SettingsPage") },
            ],
          },
          { path: "prijave/:number", lazy: () => import("@/features/reports/ReportDetailPage") },
          { element: <RequireModerator />, children: [{ path: "moderacija", lazy: () => import("@/features/moderation/ModerationPage") }] },
          { element: <RequireSuperAdmin />, children: [{ path: "admin", lazy: () => import("@/features/admin/AdminPage") }] },
          { path: ":citySlug", lazy: () => import("@/features/home/CityHomePage") },
          { path: ":citySlug/prijave", lazy: () => import("@/features/reports/FeedPage") },
          { path: ":citySlug/analitika", lazy: () => import("@/features/analytics/AnalyticsPage") },
          { path: ":citySlug/institucije", lazy: async () => ({ Component: (await import("@/features/institutions/InstitutionPages")).DirectoryComponent }) },
          { path: "institucije/:slug", lazy: async () => ({ Component: (await import("@/features/institutions/InstitutionPages")).ProfileComponent }) },
          { path: ":citySlug/rijeseno", lazy: async () => ({ Component: (await import("@/features/reports/FeedPage")).ResolvedComponent }) },
          { path: ":citySlug/vijesti", lazy: () => import("@/features/news/NewsPage") },
          ...devRoutes,
          { path: "*", element: <NotFoundPage /> },
        ],
      },
      {
        element: <RequireStaff />,
        children: [
          {
            path: "radni-prostor",
            element: <WorkspaceLayout />,
            children: [
              { index: true, lazy: async () => ({ Component: (await import("@/features/workspace/WorkspacePages")).OverviewComponent }) },
              { path: "prijave", lazy: async () => ({ Component: (await import("@/features/workspace/WorkspacePages")).QueueComponent }) },
              { path: "ponovno-otvaranje", lazy: async () => ({ Component: (await import("@/features/workspace/WorkspacePages")).ReopenComponent }) },
              { path: "obavjestenja", lazy: () => import("@/features/workspace/AnnouncementsPage") },
            ],
          },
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
