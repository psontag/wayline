import { Button, type ButtonProps, cn, IconButton } from "@wayline/ui";
import { CircleCheck, Download, Heart, Trash2, X } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import type { Selection } from "./useSelection";
import type { TripActionsState } from "./useTripActions";

/** Actions for the selected trips, under the list. Escape clears them. */
export function SelectionBar({
  selection,
  all,
  actions,
}: {
  selection: Selection;
  /** Trips that Select all takes. */
  all: string[];
  actions: TripActionsState;
}) {
  const { t } = useTranslation("tripList");
  const { selected, clear } = selection;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) clear();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clear]);

  const then = (action: (ids: string[]) => unknown) => () => {
    void action(selected);
    clear();
  };

  return (
    <div
      role="toolbar"
      aria-label={t("select.label")}
      className="flex flex-col gap-1 border-t border-border p-2"
    >
      <div className="flex items-center gap-2">
        <IconButton
          size="sm"
          label={t("select.clear")}
          icon={<X aria-hidden />}
          onClick={clear}
        />
        <span className="flex-1 text-sm font-bold" role="status">
          {t("select.count", { count: selected.length })}
        </span>
        {!all.every(selection.has) && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => selection.select(all)}
          >
            {t("select.all")}
          </Button>
        )}
      </div>
      <div className="grid grid-cols-4 gap-1">
        <BarButton disabled={actions.busy} onClick={then(actions.want)}>
          <Heart aria-hidden />
          {t("group.wanted")}
        </BarButton>
        <BarButton disabled={actions.busy} onClick={then(actions.complete)}>
          <CircleCheck aria-hidden />
          {t("group.completed")}
        </BarButton>
        <BarButton disabled={actions.busy} onClick={then(actions.exportGpx)}>
          <Download aria-hidden />
          {t("gpx")}
        </BarButton>
        <BarButton
          className="text-danger"
          disabled={actions.busy}
          onClick={then(actions.remove)}
        >
          <Trash2 aria-hidden />
          {t("delete")}
        </BarButton>
      </div>
    </div>
  );
}

/** Icon over its name, so four fit next to each other on phones. */
function BarButton({ className, ...props }: ButtonProps) {
  return (
    <Button
      variant="ghost"
      className={cn("h-12 flex-col gap-1 px-1 text-xs", className)}
      {...props}
    />
  );
}
