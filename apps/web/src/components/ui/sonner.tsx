import { CircleAlert, CircleCheck, Info, Loader2, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { Toaster as Sonner, toast, type ToasterProps } from "sonner";
import { connectToaster } from "@/lib/toast";

// Light toasts above the mobile bottom navigation; announced politely by sonner (aria-live).
// Loaded lazily by App.tsx; code raises toasts through `@/lib/toast`, never through sonner directly.
function Toaster(props: ToasterProps) {
  // Sonner (a child) subscribes in its own effect, which runs before this one.
  useEffect(() => connectToaster(toast), []);
  return (
    <Sonner
      theme="light"
      position="bottom-center"
      offset={{ bottom: 24 }}
      mobileOffset={{ bottom: "calc(var(--app-bottomnav-h) + 12px)" }}
      gap={8}
      icons={{
        success: <CircleCheck className="size-[18px] text-success-fg" />,
        info: <Info className="size-[18px] text-info-fg" />,
        warning: <TriangleAlert className="size-[18px] text-warning-fg" />,
        error: <CircleAlert className="size-[18px] text-danger-fg" />,
        loading: <Loader2 className="size-[18px] animate-spin text-muted-foreground" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-lg !border !border-ink-200 !bg-surface !text-foreground !shadow-lg !font-sans !text-body-sm !gap-3 !px-4 !py-3",
          title: "!font-semibold",
          description: "!text-muted-foreground",
          actionButton: "!bg-primary !text-primary-foreground !rounded-md !font-semibold",
          cancelButton: "!bg-ink-100 !text-foreground !rounded-md",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
