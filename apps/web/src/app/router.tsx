import { createBrowserRouter, redirect, type LoaderFunction, type RouteObject } from "react-router";
import { cityDetailQuery } from "@/features/cities/cities";
import { reportQuery } from "@/features/reports/reports-api";
import { queryClient } from "./query-client";
import { AuthLayout } from "@/layouts/AuthLayout";
import { PublicShell } from "@/layouts/PublicShell";
import { AccessDeniedPage, NotFoundPage, RouteErrorBoundary } from "@/features/system/SystemPages";
import { RoleShell } from "@/layouts/RoleShell";
import { CitizenOnly, GuestOnly, RequireAuth, RequireModerator, RequireOverview, RequireStaff, RequireSuperAdmin, RequireWorker, RequireWorkspace } from "./guards";
import { RootLayout } from "./RootLayout";

// Route modules export `Component` and are code-split per page (spec §29 route-based splitting).
// These loaders only *start* the page's main request, in parallel with downloading its code, and
// return at once; the page reads the same TanStack Query cache entry. Saves one round trip on LCP.
const startCity: LoaderFunction = ({ params }) => {
  if (params.citySlug) void queryClient.prefetchQuery(cityDetailQuery(params.citySlug));
  return null;
};
const startReport: LoaderFunction = ({ params }) => {
  const n = Number(params.number);
  if (Number.isInteger(n) && n > 0) void queryClient.prefetchQuery(reportQuery(n));
  return null;
};

/** The notice board replaced the news page (Phase 14.3): old links land on it, with the news in their tab. */
const toBoard: LoaderFunction = ({ params, request }) =>
  redirect(`/${params.citySlug}/oglasna-ploca${new URL(request.url).searchParams.get("vrsta") === "news" ? "?prikaz=vijesti" : ""}`);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The query module is imported on demand, so the entry chunk does not grow by the initiatives API. */
const startInitiative: LoaderFunction = ({ params }) => {
  const id = params.id;
  if (id && UUID.test(id)) void import("@/features/initiatives/initiatives-api").then((m) => queryClient.prefetchQuery(m.initiativeQuery(id)));
  return null;
};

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
        children: [{ path: ":citySlug/mapa", loader: startCity, lazy: () => import("@/features/map/MapPage") }],
      },
      {
        element: <PublicShell />,
        children: [
          { path: "zabranjen-pristup", element: <AccessDeniedPage /> },
          { path: "gradovi", lazy: () => import("@/features/cities/CityPickerPage") },
          { path: "korisnici/:userId", lazy: () => import("@/features/account/PublicProfilePage") },
          { path: "uslovi-koristenja", lazy: async () => ({ Component: (await import("@/features/legal/LegalPages")).TermsComponent }) },
          { path: "privatnost", lazy: async () => ({ Component: (await import("@/features/legal/LegalPages")).PrivacyComponent }) },
          { path: "izvori-podataka", lazy: () => import("@/features/news/DataSourcesPage") },
          {
            // A citizen's own pages. An institution's account goes to its own interface instead (ADR 029).
            element: <RequireAuth />,
            children: [
              {
                element: <CitizenOnly />,
                children: [
                  { path: "profil", lazy: () => import("@/features/account/ProfilePage") },
                  { path: "moje-prijave", lazy: () => import("@/features/account/MyReportsPage") },
                  { path: ":citySlug/inicijative/nova", loader: startCity, lazy: () => import("@/features/initiatives/InitiativeFormPage") },
                  { path: "inicijative/:id/uredi", loader: startInitiative, lazy: async () => ({ Component: (await import("@/features/initiatives/InitiativeFormPage")).EditComponent }) },
                ],
              },
            ],
          },
          { path: "inicijative/:id", loader: startInitiative, lazy: () => import("@/features/initiatives/InitiativeDetailPage") },
          { path: "prijave/:number", loader: startReport, lazy: () => import("@/features/reports/ReportDetailPage") },
          { element: <RequireModerator />, children: [{ path: "moderacija", lazy: () => import("@/features/moderation/ModerationPage") }] },
          { element: <RequireSuperAdmin />, children: [{ path: "admin", lazy: () => import("@/features/admin/AdminPage") }] },
          { path: ":citySlug", loader: startCity, lazy: () => import("@/features/home/CityHomePage") },
          { path: ":citySlug/prijave", loader: startCity, lazy: () => import("@/features/reports/FeedPage") },
          { path: ":citySlug/analitika", loader: startCity, lazy: () => import("@/features/analytics/AnalyticsPage") },
          { path: ":citySlug/institucije", loader: startCity, lazy: async () => ({ Component: (await import("@/features/institutions/InstitutionPages")).DirectoryComponent }) },
          { path: "institucije/:slug", lazy: async () => ({ Component: (await import("@/features/institutions/InstitutionPages")).ProfileComponent }) },
          { path: ":citySlug/rijeseno", loader: startCity, lazy: async () => ({ Component: (await import("@/features/reports/FeedPage")).ResolvedComponent }) },
          { path: ":citySlug/oglasna-ploca", loader: startCity, lazy: () => import("@/features/board/BoardPage") },
          { path: ":citySlug/vijesti", loader: toBoard },
          { path: ":citySlug/inicijative", loader: startCity, lazy: () => import("@/features/initiatives/InitiativesPage") },
          { path: ":citySlug/zrak", loader: startCity, lazy: () => import("@/features/air-quality/AirQualityPage") },
          ...devRoutes,
          { path: "*", element: <NotFoundPage /> },
        ],
      },
      {
        // Pages every account has, in the person's own shell (ADR 029): the workspace for staff and leadership, the
        // worker app for field workers, the public app for citizens. The addresses stay the same for everyone.
        element: <RequireAuth />,
        children: [
          {
            element: <RoleShell />,
            children: [
              { path: "aktivnosti", lazy: () => import("@/features/notifications/NotificationsPage") },
              { path: "postavke", lazy: () => import("@/features/account/SettingsPage") },
            ],
          },
        ],
      },
      {
        // Field workers' own app (Phase 14.4; a shell of its own since 15.1): their tasks, phones first.
        element: <RequireWorker />,
        children: [
          {
            path: "zadaci",
            lazy: async () => ({ Component: (await import("@/layouts/WorkerLayout")).WorkerLayout }),
            children: [
              { index: true, lazy: async () => ({ Component: (await import("@/features/work/WorkerPages")).ListComponent }) },
              { path: ":taskId", lazy: async () => ({ Component: (await import("@/features/work/WorkerPages")).TaskComponent }) },
            ],
          },
        ],
      },
      {
        element: <RequireWorkspace />,
        children: [
          {
            path: "radni-prostor",
            // Lazy, with its strings: only staff and leadership ever open the workspace (docs/PERFORMANCE.md §1).
            lazy: async () => ({ Component: (await import("@/layouts/WorkspaceLayout")).WorkspaceLayout }),
            children: [
              {
                element: <RequireStaff />,
                children: [
                  { index: true, lazy: () => import("@/features/workspace/CommandCentre") },
                  { path: "prijave", lazy: async () => ({ Component: (await import("@/features/workspace/WorkspacePages")).QueueComponent }) },
                  { path: "ponovno-otvaranje", lazy: async () => ({ Component: (await import("@/features/workspace/WorkspacePages")).ReopenComponent }) },
                  { path: "obavjestenja", lazy: () => import("@/features/workspace/AnnouncementsPage") },
                  { path: "radnici", lazy: () => import("@/features/work/WorkersPage") },
                ],
              },
              // The city overview for city and municipal leadership (Phase 14.5, ADR 027), and the staff's „Uvid" (Phase 15.2).
              { element: <RequireOverview />, children: [{ path: "grad", lazy: () => import("@/features/leadership/CityOverviewPage") }] },
            ],
          },
        ],
      },
      // Focused, full-screen flow (no app chrome), like a lesson in Duolingo.
      {
        element: <RequireAuth />,
        children: [{ element: <CitizenOnly />, children: [{ path: "prijavi", lazy: () => import("@/features/report-wizard/WizardPage") }] }],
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
          { path: "dovrsi-prijavu", lazy: () => import("@/features/auth/CompleteGoogleSignupPage") },
          { path: "potvrda-emaila", lazy: () => import("@/features/auth/VerifyEmailPage") },
          // An account its institution made: its own password and the terms before anything else (ADR 030).
          { path: "prva-prijava", lazy: () => import("@/features/auth/FirstPasswordPage") },
          // Guests and signed-in people alike: the page asks for the invited account itself.
          { path: "pozivnica", lazy: () => import("@/features/work/InvitationPage") },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
