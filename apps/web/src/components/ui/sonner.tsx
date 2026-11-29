import { CircleAlert, CircleCheck, Info, Loader2, TriangleAlert } from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

// Light toasts above the mobile bottom navigation; announced politely by sonner (aria-live).
function Toaster(props: ToasterProps) {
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
            "!rounded-lg !border !border-moss-200 !bg-surface !text-foreground !shadow-lg !font-sans !text-body-sm !gap-3 !px-4 !py-3",
          title: "!font-semibold",
          description: "!text-muted-foreground",
          actionButton: "!bg-primary !text-primary-foreground !rounded-md !font-semibold",
          cancelButton: "!bg-moss-100 !text-foreground !rounded-md",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
