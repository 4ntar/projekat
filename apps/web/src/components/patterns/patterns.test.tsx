import { REPORT_STATUSES } from "@mojgrad/shared";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { KpiTile } from "./KpiTile";
import { StatusPill } from "./StatusPill";
import { SupportCapsule } from "./SupportCapsule";

const LABELS: Record<string, string> = {
  SUBMITTED: "Zaprimljeno",
  UNDER_REVIEW: "U razmatranju",
  VERIFIED: "Potvrđeno",
  PLANNED: "Planirano",
  IN_PROGRESS: "Radovi u toku",
  RESOLVED: "Riješeno",
  REJECTED: "Odbijeno",
  DUPLICATE: "Duplikat",
  REOPENED: "Ponovo otvoreno",
};

describe("StatusPill (AC-A11Y-01)", () => {
  it.each(REPORT_STATUSES)("%s renders an icon and a Bosnian text label", (status) => {
    const { container } = renderWithProviders(<StatusPill status={status} />);
    expect(screen.getByText(LABELS[status]!)).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});

describe("SupportCapsule (AC-VOTE-05)", () => {
  it("upvotes, and toggling the same vote removes it", async () => {
    const onVote = vi.fn();
    const { rerender } = renderWithProviders(<SupportCapsule up={3} down={1} myVote={null} onVote={onVote} />);
    const up = screen.getByRole("button", { name: /Podržavam/ });
    expect(up).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(up);
    expect(onVote).toHaveBeenLastCalledWith(1);

    rerender(<SupportCapsule up={4} down={1} myVote={1} onVote={onVote} />);
    expect(screen.getByRole("button", { name: /Podržavam/ })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: /Podržavam/ }));
    expect(onVote).toHaveBeenLastCalledWith(null);
  });

  it("switches from upvote to downvote", async () => {
    const onVote = vi.fn();
    renderWithProviders(<SupportCapsule up={4} down={1} myVote={1} onVote={onVote} />);
    await userEvent.click(screen.getByRole("button", { name: /Nije prioritet/ }));
    expect(onVote).toHaveBeenLastCalledWith(-1);
  });

  it("does not vote when disabled, and says why", async () => {
    const onVote = vi.fn();
    renderWithProviders(<SupportCapsule up={4} down={1} myVote={null} onVote={onVote} disabledReason="Ovo je tvoja prijava." />);
    const up = screen.getByRole("button", { name: /Podržavam/ });
    expect(up).toHaveAttribute("aria-disabled", "true");
    // The reason is the button's accessible description (tooltip on hover/focus, toast on tap).
    expect(up).toHaveAccessibleDescription("Ovo je tvoja prijava.");
    await userEvent.click(up);
    expect(onVote).not.toHaveBeenCalled();
  });

  it("announces the net support in a live region", () => {
    renderWithProviders(<SupportCapsule up={15} down={3} myVote={null} />);
    expect(screen.getByText(/Podrška zajednice: 12/)).toHaveAttribute("aria-live", "polite");
  });
});

describe("KpiTile deltas never rely on colour alone (AC-ANL-03)", () => {
  it("describes an improvement in words", () => {
    renderWithProviders(
      <KpiTile label="Riješeno" value="63" delta={{ ratio: 0.21, better: "up", comparedTo: "u odnosu na prošli mjesec" }} />,
    );
    expect(screen.getByText(/\+21 % u odnosu na prošli mjesec/)).toBeInTheDocument();
  });

  it("says when there is not enough data instead of showing a misleading delta", () => {
    renderWithProviders(<KpiTile label="Medijan" value="4,5 dana" delta={{ ratio: null, better: "down", comparedTo: "" }} />);
    expect(screen.getByText("Nedovoljno podataka za poređenje")).toBeInTheDocument();
  });
});
