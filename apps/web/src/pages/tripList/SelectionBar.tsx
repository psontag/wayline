import { Button } from "@wayline/ui";
import { CircleCheck, Download, Heart, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TripActionsState } from "./useTripActions";

/** Actions for the selected trips, under the list. */
export function SelectionBar({
  ids,
  actions,
  onDone,
}: {
  ids: string[];
  actions: TripActionsState;
  /** Leaves the select mode. */
  onDone: () => void;
}) {
  const { t } = useTranslation("tripList");
  const off = !ids.length || actions.busy;
  const then = (action: (ids: string[]) => unknown) => () => {
    action(ids);
    onDone();
  };
  return (
    <div
      role="toolbar"
      aria-label={t("select.label")}
      className="flex flex-col gap-2 border-t border-border px-2 py-3"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold" role="status">
          {t("select.count", { count: ids.length })}
        </span>
        <Button size="sm" variant="ghost" onClick={onDone}>
          {t("select.done")}
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" disabled={off} onClick={then(actions.want)}>
          <Heart aria-hidden />
          {t("group.wanted")}
        </Button>
        <Button size="sm" disabled={off} onClick={then(actions.complete)}>
          <CircleCheck aria-hidden />
          {t("group.completed")}
        </Button>
        <Button size="sm" disabled={off} onClick={then(actions.exportGpx)}>
          <Download aria-hidden />
          {t("gpx")}
        </Button>
        <Button
          size="sm"
          variant="danger"
          disabled={off}
          onClick={then(actions.remove)}
        >
          <Trash2 aria-hidden />
          {t("delete")}
        </Button>
      </div>
    </div>
  );
}
