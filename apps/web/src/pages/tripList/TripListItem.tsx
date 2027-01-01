import { Link } from "@tanstack/react-router";
import {
  addDays,
  asksIfRidden,
  localTimeToDate,
  type TripSummary,
} from "@wayline/domain";
import {
  Button,
  ChangeNotice,
  DateButton,
  IconButton,
  Menu,
  MenuItem,
  TripRow,
  type TripRowProps,
  useFormat,
} from "@wayline/ui";
import {
  CalendarCheck,
  CircleCheck,
  Download,
  ChevronRight,
  Ellipsis,
  Heart,
  Trash2,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { today as localToday } from "../../today";
import { FarTown } from "./FarTown";
import { tripColor } from "./tripView";
import type { TripActionsState } from "./useTripActions";

/** A trip in the list with its actions. */
export function TripListItem({
  trip,
  actions,
  ...row
}: {
  trip: TripSummary;
  actions: TripActionsState;
} & Pick<
  TripRowProps,
  "selection" | "open" | "highlighted" | "onClick" | "onHover"
>) {
  const { t } = useTranslation("tripList");
  const format = useFormat();
  const ref = useRef<HTMLLIElement>(null);
  const { open } = row;
  // A click on the map can open a row that is out of view.
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const today = localToday();
  const draft = trip.status === "draft";
  const asks = !trip.shared && asksIfRidden(trip, today);
  const date = (iso: string) => localTimeToDate(iso);
  const subtitle = trip.shared
    ? t("sharedBy", { owner: trip.owner })
    : trip.via.length > 0
      ? t("via", { towns: format.list(trip.via) })
      : trip.kind === "day-loop" && <FarTown line={trip.preview} />;

  return (
    <TripRow
      ref={ref}
      {...row}
      title={trip.name}
      {...(!draft && { color: tripColor(trip.id) })}
      subtitle={subtitle}
      stats={
        <>
          {trip.startDate && (
            <span>
              {trip.stageCount > 1
                ? format.dateRange(
                    date(trip.startDate),
                    date(addDays(trip.startDate, trip.stageCount - 1)),
                  )
                : format.date(date(trip.startDate))}
            </span>
          )}
          {trip.stageCount > 1 && (
            <span>{t("days", { count: trip.stageCount })}</span>
          )}
          <span>{format.distance(trip.stats.distance)}</span>
          <span>
            {t("ascent", { ascent: format.elevation(trip.stats.ascent) })}
          </span>
        </>
      }
      end={
        <Button
          asChild
          iconOnly
          size="sm"
          variant="ghost"
          aria-label={t("openNamed", { name: trip.name })}
        >
          <Link to="/trips/$tripId" params={{ tripId: trip.id }}>
            <ChevronRight aria-hidden />
          </Link>
        </Button>
      }
      notice={
        asks && (
          <ChangeNotice
            icon={<CalendarCheck className="size-4 shrink-0" aria-hidden />}
            title={t("ridden.question")}
            actionLabel={t("ridden.yes")}
            onAction={() => void actions.complete([trip.id])}
            secondary={{
              label: t("ridden.no"),
              onClick: () => void actions.want([trip.id]),
            }}
            disabled={actions.busy}
          />
        )
      }
    >
      <Button asChild size="sm">
        <Link to="/trips/$tripId" params={{ tripId: trip.id }}>
          {t("open")}
        </Link>
      </Button>
      {!trip.shared && (
        <>
          {draft && (
            <Button
              size="sm"
              disabled={actions.busy}
              onClick={() => void actions.keep(trip)}
            >
              {t("keep")}
            </Button>
          )}
          <DateButton
            {...(trip.startDate && { value: trip.startDate })}
            onChange={(value) => void actions.setDate(trip.id, value)}
            disabled={actions.busy}
          >
            {t(trip.startDate ? "changeDate" : "setDate")}
          </DateButton>
          <Menu
            trigger={
              <IconButton
                size="sm"
                label={t("actions")}
                icon={<Ellipsis aria-hidden />}
              />
            }
          >
            {(trip.startDate || trip.status === "completed") && (
              <MenuItem
                icon={<Heart aria-hidden />}
                disabled={actions.busy}
                onSelect={() => void actions.want([trip.id])}
              >
                {t("group.wanted")}
              </MenuItem>
            )}
            {trip.status !== "completed" && (
              <MenuItem
                icon={<CircleCheck aria-hidden />}
                disabled={actions.busy}
                onSelect={() => void actions.complete([trip.id])}
              >
                {t("group.completed")}
              </MenuItem>
            )}
            <MenuItem
              icon={<Download aria-hidden />}
              onSelect={() => void actions.exportGpx([trip.id])}
            >
              {t("exportGpx")}
            </MenuItem>
            <MenuItem
              icon={<Trash2 aria-hidden />}
              tone="danger"
              onSelect={() => actions.remove([trip.id])}
            >
              {t("delete")}
            </MenuItem>
          </Menu>
        </>
      )}
    </TripRow>
  );
}
