import type { TripSummary } from "@wayline/domain";
import { PanelSection, type PanelSectionProps } from "@wayline/ui";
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

  return (
    <PanelSection collapsible {...section}>
      {buttons && <div className="flex gap-2">{buttons}</div>}
      <ul className="flex flex-col gap-1">
        {trips.map((trip) => (
          <TripListItem
            key={trip.id}
            trip={trip}
            actions={state.actions}
            open={trip.id === state.open}
            highlighted={trip.id === state.hovered}
            onHover={(on) => state.onHover(on ? trip.id : undefined)}
            onClick={(event) =>
              !trip.shared && (event.shiftKey || event.ctrlKey || event.metaKey)
                ? selection.toggle(trip.id, event)
                : state.onToggleOpen(trip.id)
            }
            {...(!trip.shared && {
              selection: {
                checked: selection.has(trip.id),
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
