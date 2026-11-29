import { cn } from "@/lib/utils";
import { CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { isApiError } from "@/lib/api/client";

interface ErrorStateProps {
  error?: unknown;
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
  compact?: boolean;
}

/** Blame-free error with retry and a quotable request id (docs/DESIGN_SYSTEM.md §11, AC-OBS-01). */
export function ErrorState({ error, title, description, onRetry, className, compact = false }: ErrorStateProps) {
  const { t } = useTranslation();
  const offline = isApiError(error) && error.code === "NETWORK_ERROR";
  const requestId = isApiError(error) ? error.requestId : undefined;
  const Icon = offline ? CloudOff : TriangleAlert;
  return (
    <div role="alert" className={cn("flex flex-col items-center text-center", compact ? "px-4 py-6" : "px-6 py-12", className)}>
      <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-danger-tint text-danger-fg">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h3 className="text-h3">{title ?? t("states.errorTitle")}</h3>
      <p className="mt-1.5 max-w-sm text-body-sm text-muted-foreground">
        {description ?? (offline ? t("states.offline") : t("states.errorBody"))}
      </p>
      {onRetry && (
        <Button variant="secondary" className="mt-5" onClick={onRetry}>
          <RefreshCw aria-hidden="true" />
          {t("actions.retry")}
        </Button>
      )}
      {requestId && (
        <details className="mt-4 text-caption text-muted-foreground">
          <summary className="cursor-pointer select-none">{t("states.requestId")}</summary>
          <code className="mt-1 block font-mono">{requestId}</code>
        </details>
      )}
    </div>
  );
}
