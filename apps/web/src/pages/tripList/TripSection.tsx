import type { TripSummary } from "@wayline/domain";
import { Button, PanelSection, type PanelSectionProps } from "@wayline/ui";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { TripListItem } from "./TripListItem";
import type { Selection } from "./useSelection";
import type { TripActionsState } from "./useTripActions";

/** What the rows of all sections share. */
export type TripListState = {
  actions: TripActionsState;
  selection: Selection;
  /** Id of the open trip. */
  open: string | undefined;
  hovered: string | undefined;
  onToggleOpen: (id: string) => void;
  onHover: (id: string | undefined) => void;
};

/** One group of trips. Shows nothing without trips. */
export function TripSection({
  trips,
  state,
  buttons,
  ...section
}: {
  trips: TripSummary[];
  state: TripListState;
  /** Actions on the whole group. */
  buttons?: ReactNode;
} & Pick<
  PanelSectionProps,
  "icon" | "title" | "summary" | "defaultOpen" | "onOpenChange"
>) {
  const { t } = useTranslation("tripList");
  const { selection } = state;
  if (!trips.length) return null;
  const ids = trips.filter((trip) => !trip.shared).map((trip) => trip.id);
  const allOn = ids.every(selection.has);
  const selectAll = selection.active && ids.length > 0 && (
    <Button size="sm" onClick={() => selection.set(ids, !allOn)}>
      {t(allOn ? "select.none" : "select.all")}
    </Button>
  );

  return (
    <PanelSection collapsible {...section}>
      {(selectAll || buttons) && (
        <div className="flex gap-2">
          {selectAll}
          {buttons}
        </div>
      )}
      <ul className="flex flex-col gap-1">
        {trips.map((trip) => (
          <TripListItem
            key={trip.id}
            trip={trip}
            actions={state.actions}
            open={!selection.active && trip.id === state.open}
            highlighted={trip.id === state.hovered}
            onHover={(on) => state.onHover(on ? trip.id : undefined)}
            onClick={(event) =>
              selection.active
                ? selection.toggle(trip.id, event)
                : state.onToggleOpen(trip.id)
            }
            {...(!trip.shared && {
              selection: {
                checked: selection.has(trip.id),
                active: selection.active,
                label: t("select.one", { name: trip.name }),
                onToggle: (event) => selection.toggle(trip.id, event),
              },
            })}
          />
        ))}
      </ul>
    </PanelSection>
  );
}
