// The worker's completion photos: one to three, taken with the camera or picked from the gallery, uploaded at
// once as RESOLUTION images (the API attaches them to the task when the work is sent).
import { LIMITS } from "@mojgrad/shared";
import { AlertTriangle, Camera, ImagePlus, Loader2, X } from "lucide-react";
import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { compressImage } from "@/features/report-wizard/image-compress";
import { uploadImage } from "@/features/reports/reports-api";
import { useOnlineStatus } from "@/hooks/use-online-status";
import "@/i18n/areas/work";

export type PhotoItem = { localId: string; preview: string; imageId: string | null; failed: boolean };

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/heic";
const MAX = LIMITS.workTaskImages.max;

/** The uploaded ones, in the order the worker added them. */
export const readyImageIds = (items: PhotoItem[]) => items.flatMap((p) => (p.imageId && !p.failed ? [p.imageId] : []));
export const isUploading = (items: PhotoItem[]) => items.some((p) => !p.imageId && !p.failed);

export function CompletionPhotos({ items, setItems, describedBy }: { items: PhotoItem[]; setItems: Dispatch<SetStateAction<PhotoItem[]>>; describedBy?: string }) {
  const { t } = useTranslation();
  const online = useOnlineStatus();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  // Previews are object URLs: release them when the page closes.
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => () => itemsRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  const add = (files: FileList | null) => {
    for (const file of [...(files ?? [])].slice(0, MAX - items.length)) {
      const localId = crypto.randomUUID();
      setItems((list) => [...list, { localId, preview: URL.createObjectURL(file), imageId: null, failed: false }]);
      const settle = (patch: Partial<PhotoItem>) => setItems((list) => list.map((x) => (x.localId === localId ? { ...x, ...patch } : x)));
      void compressImage(file)
        .then((blob) => uploadImage(blob, "RESOLUTION", () => undefined))
        .then((img) => settle({ imageId: img.imageId }))
        .catch(() => settle({ failed: true }));
    }
  };
  const remove = (item: PhotoItem) => {
    URL.revokeObjectURL(item.preview);
    setItems((list) => list.filter((x) => x.localId !== item.localId));
  };
  const full = items.length >= MAX;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-body font-bold text-ink-900">{t("work.photos")}</p>
        <span className="text-caption font-semibold text-ink-600 tabular">{t("work.task.photosCount", { n: items.length, max: MAX })}</span>
      </div>
      {items.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-3">
          {items.map((item, i) => (
            <li key={item.localId} className="relative size-24 rounded-2xl bg-ink-100 sm:size-28">
              <img src={item.preview} alt={t("work.photoAlt", { n: i + 1 })} className="size-full rounded-2xl object-cover" />
              {(!item.imageId || item.failed) && (
                <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-ink-950/45 text-white">
                  {item.failed ? (
                    <AlertTriangle className="size-6" aria-label={t("work.task.uploadFailed")} />
                  ) : (
                    <Loader2 className="size-6 animate-spin" aria-label={t("work.task.uploading")} />
                  )}
                </span>
              )}
              {/* 44 × 44 hit area around a small visible button. */}
              <button
                type="button"
                onClick={() => remove(item)}
                aria-label={t("work.task.removePhoto", { n: i + 1 })}
                className="group absolute -top-2.5 -right-2.5 flex size-11 items-center justify-center rounded-full outline-none"
              >
                <span className="flex size-7 items-center justify-center rounded-full bg-white text-ink-800 shadow-md ring-1 ring-ink-900/10 group-focus-visible:ring-[3px] group-focus-visible:ring-brand-300">
                  <X className="size-4" aria-hidden="true" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.some((x) => x.failed) && (
        <p role="alert" className="mt-2 text-caption font-semibold text-danger-fg">
          {t("work.task.uploadFailed")}
        </p>
      )}
      {!full && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button type="button" size="lg" disabled={!online} aria-describedby={online ? describedBy : "work-photos-offline"} onClick={() => cameraRef.current?.click()}>
            <Camera aria-hidden="true" />
            {t("work.task.takePhoto")}
          </Button>
          <Button type="button" size="lg" variant="secondary" disabled={!online} aria-describedby={online ? describedBy : "work-photos-offline"} onClick={() => galleryRef.current?.click()}>
            <ImagePlus aria-hidden="true" />
            {t("work.task.fromGallery")}
          </Button>
        </div>
      )}
      {!online && (
        <p id="work-photos-offline" className="mt-2 text-caption font-semibold text-ink-700">
          {t("work.task.offline")}
        </p>
      )}
      <input
        ref={cameraRef}
        type="file"
        accept={ACCEPT}
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={galleryRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
