// Wizard draft persisted in IndexedDB, so a lost signal or a closed tab never loses a report.
import type { UploadedImage } from "@mojgrad/shared";
import { del, get, set } from "idb-keyval";
import { PENDING_UPLOAD_TTL_HOURS } from "@mojgrad/shared";

const KEY = "mg.reportDraft.v1";

export interface ReportDraft {
  clientSubmissionId: string;
  citySlug: string;
  step: number;
  categoryId: string | null;
  photos: UploadedImage[];
  location: { lat: number; lng: number } | null;
  addressText: string;
  locationNote: string;
  title: string;
  description: string;
  isAnonymousPublic: boolean;
  updatedAt: number;
}

export function emptyDraft(citySlug: string): ReportDraft {
  return {
    clientSubmissionId: crypto.randomUUID(),
    citySlug,
    step: 0,
    categoryId: null,
    photos: [],
    location: null,
    addressText: "",
    locationNote: "",
    title: "",
    description: "",
    isAnonymousPublic: false,
    updatedAt: Date.now(),
  };
}

export async function loadDraft(): Promise<ReportDraft | null> {
  try {
    const draft = await get<ReportDraft>(KEY);
    if (!draft) return null;
    // Uploads expire server-side; drop photos a little before the TTL to avoid attach errors.
    const maxAge = (PENDING_UPLOAD_TTL_HOURS - 2) * 3600_000;
    if (Date.now() - draft.updatedAt > maxAge) draft.photos = [];
    return draft;
  } catch {
    return null;
  }
}

export async function saveDraft(draft: ReportDraft): Promise<void> {
  try {
    await set(KEY, { ...draft, updatedAt: Date.now() });
  } catch {
    // storage unavailable (private mode): the wizard still works, only without recovery
  }
}

export async function clearDraft(): Promise<void> {
  try {
    await del(KEY);
  } catch {
    // ignore
  }
}

export const isDraftMeaningful = (d: ReportDraft) => Boolean(d.categoryId || d.photos.length || d.title || d.description);
