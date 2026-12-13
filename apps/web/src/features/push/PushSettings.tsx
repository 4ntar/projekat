// Settings → „Obavještenja na telefonu" (Phase 14.6, ADR 028): pushes on this device, the kinds (for all the
// person's devices) and a test push. The browser asks for permission only when the person turns pushes on.
import type { PushKind, PushPreferences } from "@mojgrad/shared";
import { BellRing } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { isApiError } from "@/lib/api/client";
import { toast } from "@/lib/toast";
import { useDisablePush, useEnablePush, usePushSettings, useSavePushPreferences, useTestPush, useThisDevice } from "./push-api";
import { askPushPermission, pushPermission, pushSupport, type PushPermission } from "./push-device";
import "@/i18n/areas/account";

const errorText = (error: unknown, fallback: string) => (isApiError(error) ? (error.detail ?? fallback) : fallback);

export function PushSettings({ publicKey }: { publicKey: string }) {
  const { t } = useTranslation();
  const [support] = useState(pushSupport);
  const [permission, setPermission] = useState<PushPermission>(pushPermission);
  const device = useThisDevice();
  const hash = device.data?.hash ?? null;
  const settings = usePushSettings(hash, !device.isPending);
  const save = useSavePushPreferences(hash);
  const enable = useEnablePush();
  const disable = useDisablePush();
  const test = useTestPush();

  if (device.isPending || settings.isPending) return <Skeleton className="h-56 rounded-3xl" />;
  if (settings.isError) return <ErrorState compact error={settings.error} onRetry={() => void settings.refetch()} />;

  const { preferences, devices, available } = settings.data;
  const on = settings.data.thisDevice === true && !!device.data;
  const busy = enable.isPending || disable.isPending;

  const turnOn = async () => {
    // First thing in the click: Safari shows its prompt only during the person's gesture.
    const answer = await askPushPermission();
    setPermission(answer);
    if (answer !== "granted") {
      toast.error(t("account.push.permissionRefused"));
      return;
    }
    enable.mutate(publicKey, {
      onSuccess: () => toast.success(t("account.push.enabled")),
      onError: (error) => toast.error(errorText(error, t("account.push.enableFailed"))),
    });
  };
  const turnOff = () => {
    if (!device.data) return;
    disable.mutate(device.data, {
      onSuccess: () => toast.success(t("account.push.disabled")),
      onError: (error) => toast.error(errorText(error, t("account.push.disableFailed"))),
    });
  };
  const sendTest = () => {
    if (!device.data) return;
    test.mutate(device.data, {
      onSuccess: (result) => {
        if (result === "sent") toast.success(t("account.push.testSent"));
        else toast.error(result === "gone" ? t("account.push.testGone") : t("account.push.testFailed"));
      },
      onError: (error) => toast.error(errorText(error, t("account.push.testFailed"))),
    });
  };
  const setKind = (kind: PushKind, value: boolean) => {
    const next: PushPreferences = { ...preferences, [kind]: value };
    save.mutate(next, { onError: (error) => toast.error(errorText(error, t("account.push.saveFailed"))) });
  };

  const blocked = support !== "supported" ? support : permission === "denied" && !on ? "denied" : null;

  return (
    <div className="space-y-6">
      <p className="text-body text-ink-700">{t("account.push.intro")}</p>

      <div className="rounded-2xl bg-ink-50 p-4">
        {blocked ? (
          <p className="text-body-sm text-ink-700">{t(`account.push.blocked.${blocked}`)}</p>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4">
              <label htmlFor="push-device" className="cursor-pointer">
                <span className="block text-body font-bold text-ink-900">{t("account.push.thisDevice")}</span>
                <span className="mt-1 block text-body-sm text-ink-600">
                  {on ? t("account.push.deviceOn") : permission === "granted" ? t("account.push.deviceOff") : t("account.push.deviceOffAsk")}
                </span>
              </label>
              <Switch id="push-device" checked={on} disabled={busy} aria-busy={busy} onCheckedChange={(next) => (next ? void turnOn() : turnOff())} />
            </div>
            {on && (
              <Button variant="secondary" size="sm" className="mt-4" loading={test.isPending} onClick={sendTest}>
                <BellRing aria-hidden="true" />
                {t("account.push.test")}
              </Button>
            )}
          </>
        )}
      </div>

      <fieldset>
        <legend className="text-title text-ink-900">{t("account.push.kindsTitle")}</legend>
        <p className="mt-1 text-body-sm text-ink-600">{devices === 0 ? t("account.push.noDevices") : t("account.push.devices", { count: devices })}</p>
        <ul className="mt-3 divide-y divide-ink-100 rounded-3xl bg-ink-50">
          {available.map((kind) => (
            <li key={kind} className="flex items-start justify-between gap-4 p-4">
              <label htmlFor={`push-kind-${kind}`} className="cursor-pointer">
                <span className="block text-body font-bold text-ink-900">{t(`account.push.kinds.${kind}`)}</span>
                <span className="mt-1 block text-body-sm text-ink-600">{t(`account.push.kindHints.${kind}`)}</span>
              </label>
              <Switch id={`push-kind-${kind}`} checked={preferences[kind]} onCheckedChange={(value) => setKind(kind, value)} />
            </li>
          ))}
        </ul>
      </fieldset>
    </div>
  );
}
