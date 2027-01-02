import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useLocation } from "@tanstack/react-router";
import { tripFromLink } from "@wayline/trips";
import { Button, MessagePanel } from "@wayline/ui";
import { MapPinOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ErrorScreen } from "../../components/ErrorPanel";
import { useSaveTrip } from "../../data/queries";
import { useServices } from "../../data/ServicesProvider";
import { errorCode, shouldRetry } from "../../errors";

/** Saves the trip in the link as a draft and opens it. */
export function OpenTripPage() {
  const { t } = useTranslation("openTrip");
  const { t: tCommon } = useTranslation("common");
  const text = useLocation({ select: (location) => location.hash });
  const { trips } = useServices();
  const save = useSaveTrip();
  const opened = useQuery({
    queryKey: ["openTrip", text],
    queryFn: async () => {
      const trip = await tripFromLink(text);
      try {
        // Opened before, maybe changed since.
        return (await trips.get(trip.id)).id;
      } catch (error) {
        if (errorCode(error) !== "NOT_FOUND") throw error;
      }
      const now = new Date().toISOString();
      const draft = { ...trip, createdAt: now, updatedAt: now };
      return (await save.mutateAsync(draft)).id;
    },
    retry: shouldRetry,
    // The trip can be deleted before the link opens again.
    gcTime: 0,
  });

  if (opened.data) {
    return (
      <Navigate to="/trips/$tripId" params={{ tripId: opened.data }} replace />
    );
  }
  if (!opened.error) {
    return (
      <p role="status" className="p-5 text-text-muted">
        {t("opening")}
      </p>
    );
  }
  if (errorCode(opened.error) !== "INVALID") {
    return (
      <ErrorScreen
        error={opened.error}
        title={t("failed")}
        onRetry={() => void opened.refetch()}
      />
    );
  }
  return (
    <div role="alert" className="mx-auto w-full max-w-sm">
      <MessagePanel
        icon={<MapPinOff aria-hidden />}
        title={t("empty.title")}
        text={t("empty.text")}
        actions={
          <Button asChild variant="primary">
            <Link to="/trips">{tCommon("errors.action.back")}</Link>
          </Button>
        }
      />
    </div>
  );
}
