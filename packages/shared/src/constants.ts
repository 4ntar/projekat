// Product limits shared by zod schemas (API and forms) and UI copy.

export const LIMITS = {
  displayName: { min: 2, max: 40 },
  password: { min: 10, max: 128 },
  email: { max: 254 },
  reportTitle: { min: 8, max: 120 },
  reportDescription: { min: 20, max: 2000 },
  addressText: { max: 200 },
  locationNote: { max: 200 },
  comment: { min: 1, max: 2000 },
  reason: { max: 1000 },
  searchQuery: { min: 2, max: 120 },
  citizenImagesPerReport: 6,
  staffImagesPerTransition: 6,
  uploadMaxBytes: 10 * 1024 * 1024,
  uploadMaxPixels: 40_000_000,
  uploadMinDimension: 200,
  feedPageSize: { default: 20, max: 50 },
  tablePageSize: { default: 25, max: 100 },
  mapPointCap: 2000,
  nearbyRadiusMeters: { default: 1500, max: 5000 },
  similarRadiusMeters: 250,
  initiativeTitle: { min: 8, max: 120 },
  initiativeDescription: { min: 20, max: 4000 },
  initiativeGoal: { min: 10, max: 300 },
  initiativeUpdate: { min: 3, max: 2000 },
  imagesPerInitiative: 4,
  workTaskInstructions: { min: 3, max: 1000 },
  workTaskNote: { max: 1000 },
  workTaskReturnNote: { min: 3, max: 1000 },
  workTaskImages: { min: 1, max: 3 },
} as const;

export const FEEDBACK_WINDOW_DAYS = 30;
export const PENDING_UPLOAD_TTL_HOURS = 24;
/** A worker invitation link works once, for this many days (Phase 14.4). */
export const WORKER_INVITATION_TTL_DAYS = 7;
/** A temporary password for an account an institution made works for this many days (Phase 15.3, ADR 030). */
export const TEMPORARY_PASSWORD_TTL_DAYS = 7;
export const KPI_MIN_N = 5;
/** The city overview's periods (Phase 14.5). Here, not in leadership-contracts, so the web page imports it without zod. */
export const LEADERSHIP_RANGES = ["7d", "30d", "90d", "365d"] as const;
export type LeadershipRange = (typeof LEADERSHIP_RANGES)[number];
export const DEFAULT_TIMEZONE = "Europe/Sarajevo";

/** City slugs that would collide with top-level app routes (docs/ARCHITECTURE.md §8.2). */
export const RESERVED_CITY_SLUGS: readonly string[] = [
  "o-platformi", "gradovi", "prijave", "prijavi", "prijavi-se", "registracija",
  "zaboravljena-lozinka", "nova-lozinka", "potvrda-emaila", "aktivnosti", "profil",
  "korisnici", "postavke", "privatnost", "uslovi-koristenja", "izvori-podataka",
  "institucije", "inicijative", "radni-prostor", "moderacija", "admin",
  "zabranjen-pristup", "offline", "dev", "api", "media", "assets", "zadaci", "pozivnica",
];

/**
 * Display-name terms reserved to prevent impersonating institutions or staff (docs/SECURITY.md §6).
 * Compared against normalizeForSearch(displayName).
 */
export const RESERVED_DISPLAY_NAME_TERMS: readonly string[] = [
  "admin", "administrator", "moderator", "mojgrad", "sluzbeno", "sluzbeni",
  "gradska uprava", "opcina", "opstina", "vlada", "policija", "institucija",
  "gradonacelnik", "nacelnik", "support", "podrska tim",
];

/** Emergency numbers shown in the wizard. Verify against an official source before launch (ARCHITECTURE G-22). */
export const EMERGENCY_NUMBERS = { police: "122", fire: "123", ambulance: "124" } as const;

/** Version of the terms of use and privacy notice users accept at registration. */
export const TERMS_VERSION = "2026-11";
