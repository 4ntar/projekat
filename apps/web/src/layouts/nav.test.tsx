import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import "@/i18n";
import { sessionQueryKey, type Session } from "@/features/session/session";
import { BottomNav } from "./BottomNav";

const GUEST: Session = { user: null, memberships: [], workerMemberships: [], leadershipMemberships: [] };

/** The pill nav on `path`, with the city list and a guest session already cached (no network). */
function renderNav(path: string, cities: { slug: string }[] | undefined = [{ slug: "sarajevo" }]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(sessionQueryKey, GUEST);
  if (cities) client.setQueryData(["cities"], cities);
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/gradovi" element={<BottomNav />} />
          <Route path="/:citySlug/*" element={<BottomNav />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const link = (name: string) => screen.getByRole("link", { name });

afterEach(() => localStorage.clear());

describe("navigation current state (VA-19, VA-20)", () => {
  it("T-NAV-01 with no city chosen, no city item is marked as the current page on the city picker", () => {
    renderNav("/gradovi");
    for (const name of ["Početna", "Mapa", "Analitika"]) {
      expect(link(name)).toHaveAttribute("href", "/gradovi");
      expect(link(name)).not.toHaveAttribute("aria-current", "page");
    }
  });

  it("T-NAV-02 a one-segment URL that is not a city does not become the nav's city", () => {
    renderNav("/ne-postoji-ovakva-stranica");
    expect(link("Mapa")).toHaveAttribute("href", "/gradovi");
    expect(link("Početna")).not.toHaveAttribute("aria-current", "page");
  });

  it("T-NAV-02 a known city in the URL drives the nav and marks its home as current", () => {
    renderNav("/sarajevo");
    expect(link("Mapa")).toHaveAttribute("href", "/sarajevo/mapa");
    expect(link("Početna")).toHaveAttribute("aria-current", "page");
  });

  it("T-NAV-02 while the city list is loading, the URL city is trusted (no flicker for valid cities)", () => {
    renderNav("/sarajevo", undefined);
    expect(link("Mapa")).toHaveAttribute("href", "/sarajevo/mapa");
  });
});
