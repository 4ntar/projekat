import { afterEach, describe, expect, it } from "vitest";
import type { Session, SessionUser } from "@/features/session/session";
import { homeAfterSignIn, homePathFor } from "./city-preference";

const user: SessionUser = {
  id: "u1",
  displayName: "Test",
  avatarUrl: null,
  role: "CITIZEN",
  emailVerified: true,
  primaryCitySlug: "sarajevo",
  hasPassword: true,
  mustChangePassword: false,
};
const place = { institutionSlug: "opcina-centar", institutionName: "Općina Centar", citySlug: "sarajevo" };
const citizen: Session = { user, memberships: [], workerMemberships: [], leadershipMemberships: [] };
const staff: Session = { ...citizen, memberships: [{ ...place, role: "OFFICER" }] };
const leader: Session = { ...citizen, leadershipMemberships: [place] };
const worker: Session = { ...citizen, workerMemberships: [place] };

afterEach(() => localStorage.clear());

describe("Each role starts in its own interface (Phase 15.1, ADR 029)", () => {
  it("T-ROLE-07 home is the workspace for staff, the city overview for leadership, the tasks for workers, the city for citizens", () => {
    expect(homePathFor(staff)).toBe("/radni-prostor");
    expect(homePathFor({ ...leader, memberships: staff.memberships })).toBe("/radni-prostor");
    expect(homePathFor(leader)).toBe("/radni-prostor/grad");
    expect(homePathFor({ ...worker, leadershipMemberships: leader.leadershipMemberships })).toBe("/radni-prostor/grad");
    expect(homePathFor(worker)).toBe("/zadaci");
    expect(homePathFor(citizen)).toBe("/sarajevo");
    expect(homePathFor({ ...citizen, user: { ...user, primaryCitySlug: null } })).toBe("/gradovi");
    localStorage.setItem("mg.city", "tuzla");
    expect(homePathFor(null)).toBe("/tuzla");
  });

  it("T-ROLE-08 after sign-in an institution's account keeps ?next= only inside its own areas", () => {
    expect(homeAfterSignIn(citizen, "/prijave/12")).toBe("/prijave/12");
    expect(homeAfterSignIn(citizen, null)).toBe("/sarajevo");
    expect(homeAfterSignIn(staff, "/radni-prostor/prijave?status=SUBMITTED")).toBe("/radni-prostor/prijave?status=SUBMITTED");
    expect(homeAfterSignIn(staff, "/postavke#obavijesti")).toBe("/postavke#obavijesti");
    expect(homeAfterSignIn(worker, "/zadaci/abc")).toBe("/zadaci/abc");
    expect(homeAfterSignIn(worker, "/pozivnica?token=x")).toBe("/pozivnica?token=x");
    // A citizen's page sends an institution's account to its own home instead.
    expect(homeAfterSignIn(staff, "/prijavi")).toBe("/radni-prostor");
    expect(homeAfterSignIn(leader, "/sarajevo")).toBe("/radni-prostor/grad");
    expect(homeAfterSignIn(worker, "/radni-prostorx")).toBe("/zadaci");
  });
});

describe("Worker accounts made by the municipality (Phase 15.3, ADR 030)", () => {
  it("T-WACC-09 an account that must still choose its own password starts on that step, whatever ?next= says", () => {
    const made: Session = { ...worker, user: { ...user, emailVerified: false, mustChangePassword: true } };
    expect(homePathFor(made)).toBe("/prva-prijava");
    expect(homeAfterSignIn(made, null)).toBe("/prva-prijava");
    expect(homeAfterSignIn(made, "/zadaci/abc")).toBe("/prva-prijava");
    // Afterwards it is an ordinary worker's account.
    expect(homePathFor({ ...made, user: { ...made.user!, mustChangePassword: false } })).toBe("/zadaci");
  });
});
