import { useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ErrorScreen } from "../../components/ErrorPanel";
import { NewTripForm } from "./NewTripForm";
import { usePlaces } from "./usePlaces";

export function NewTripPage() {
  const { t } = useTranslation("newTrip");
  const { kind, request, step, area } = useSearch({ from: "/plan" });
  const { places, error, refetch } = usePlaces();

  if (error) {
    return (
      <ErrorScreen
        error={error}
        title={t("loadFailed")}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!places) {
    return (
      <p className="p-6 text-text-muted" role="status">
        {t("loading")}
      </p>
    );
  }
  return (
    <NewTripForm
      places={places}
      kind={kind}
      request={request}
      step={step ?? (request && !request.route ? "trip" : "where")}
      areaId={area}
    />
  );
}
