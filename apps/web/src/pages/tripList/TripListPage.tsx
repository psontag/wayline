import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  Button,
  EmptyState,
  PanelHeader,
  Toast,
  ToastProvider,
  ToastViewport,
  useFormat,
} from "@wayline/ui";
import { ListChecks, Plus, Trash2, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorPanel } from "../../components/ErrorPanel";
import { useTrips } from "../../data/queries";
import { today as localToday } from "../../today";
import { type TripListSearch, validateTripListSearch } from "./search";
import { SelectionBar } from "./SelectionBar";
import { TripFilters } from "./TripFilters";
import { type TripListState, TripSection } from "./TripSection";
import { TripsMap } from "./TripsMap";
import { filterTrips, mapTrips, sectionsFor, tripSections } from "./tripView";
import { useSelection } from "./useSelection";
import { useTripActions } from "./useTripActions";

/** All trips on a map, with a list to filter, select and change them. */
export function TripListPage() {
  const { t } = useTranslation("tripList");
  const format = useFormat();
  const query = useTrips();
  const actions = useTripActions();
  const today = localToday();

  // The screen also shows behind the dialog on /new, so it reads the search
  // params of any route.
  const search = validateTripListSearch(useSearch({ strict: false }));
  const navigate = useNavigate();
  const setSearch = (next: TripListSearch) =>
    void navigate({
      to: "/",
      search: validateTripListSearch({ ...search, ...next }),
      replace: true,
    });
  // Typing must not wait for the URL.
  const [q, setQ] = useState(search.q ?? "");
  const [hovered, setHovered] = useState<string>();
  const [draftsOpen, setDraftsOpen] = useState(false);

  const { data } = query;
  const { hidden } = actions;
  const { status, length } = search;
  const trips = useMemo(
    () => (data ?? []).filter((trip) => !hidden.has(trip.id)),
    [data, hidden],
  );
  const found = useMemo(
    () => tripSections(filterTrips(trips, { length, q }), today),
    [trips, length, q, today],
  );
  const shown = useMemo(() => sectionsFor(found, status), [found, status]);
  const onMap = useMemo(() => mapTrips(shown, draftsOpen), [shown, draftsOpen]);
  const completedTrips = shown.completed.flatMap((year) => year.trips);
  const own = [
    ...shown.planned,
    ...shown.wanted,
    ...completedTrips,
    ...shown.drafts,
  ].map((trip) => trip.id);

  const selection = useSelection(own);
  const open =
    !selection.active && onMap.some(({ trip }) => trip.id === search.trip)
      ? search.trip
      : undefined;
  const state: TripListState = {
    actions,
    selection,
    open,
    hovered,
    onHover: setHovered,
    onToggleOpen: (id) => setSearch({ trip: id === open ? undefined : id }),
  };
  const marked = [...selection.selected, ...(hovered ? [hovered] : [])];

  const counts = {
    planned: found.planned.length,
    wanted: found.wanted.length,
    completed: found.completed.reduce((n, year) => n + year.trips.length, 0),
  };
  const all =
    counts.planned +
    counts.wanted +
    counts.completed +
    found.drafts.length +
    found.shared.length;

  const { note } = actions;
  return (
    <ToastProvider>
      {note && (
        <Toast
          key={note.id}
          open
          onOpenChange={(on) => !on && actions.closeNote()}
          duration={8000}
          message={note.message}
          {...(note.onUndo && {
            action: { label: t("note.undo"), onClick: note.onUndo },
          })}
        />
      )}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative h-2/5 shrink-0 lg:h-auto lg:min-w-0 lg:flex-1">
          <TripsMap
            trips={onMap}
            open={open}
            marked={marked}
            onOpen={(id) =>
              selection.active ? selection.toggle(id) : setSearch({ trip: id })
            }
            onHover={setHovered}
          >
            <div className="absolute inset-x-4 bottom-4 z-toast flex justify-center">
              <ToastViewport placement="inline" />
            </div>
          </TripsMap>
        </div>
        <aside className="flex min-h-0 flex-1 flex-col border-border bg-surface max-lg:border-t lg:w-panel lg:flex-none lg:border-l">
          <div className="flex min-h-0 flex-1 flex-col overflow-auto">
            <PanelHeader
              title={t("title")}
              actions={
                <div className="flex gap-2">
                  {own.length > 0 && !selection.active && (
                    <Button size="sm" onClick={selection.start}>
                      <ListChecks aria-hidden />
                      {t("select.start")}
                    </Button>
                  )}
                  <Button asChild size="sm">
                    <Link to="/import">
                      <Upload aria-hidden />
                      {t("importGpx")}
                    </Link>
                  </Button>
                  {/* Phones have New trip in the top bar. */}
                  <Button
                    asChild
                    size="sm"
                    variant="primary"
                    className="max-md:hidden"
                  >
                    <Link to="/new">
                      <Plus aria-hidden />
                      {t("newTrip")}
                    </Link>
                  </Button>
                </div>
              }
              notice={
                trips.length > 0 && (
                  <TripFilters
                    search={search}
                    q={q}
                    counts={{ ...counts, all }}
                    onChange={(next) => {
                      if (next.q !== undefined) setQ(next.q);
                      setSearch(next);
                    }}
                  />
                )
              }
            />
            {query.isPending ? (
              <p className="p-4 text-text-muted" role="status">
                {t("loading")}
              </p>
            ) : query.isError ? (
              <div className="p-4">
                <ErrorPanel
                  error={query.error}
                  title={t("loadFailed")}
                  onRetry={() => void query.refetch()}
                />
              </div>
            ) : trips.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title={t("empty.title")}
                  text={t("empty.text")}
                  action={
                    <Button asChild>
                      <Link to="/new">{t("empty.action")}</Link>
                    </Button>
                  }
                />
              </div>
            ) : own.length + shown.shared.length === 0 ? (
              <p className="p-4 text-sm text-text-muted" role="status">
                {t("filter.nothing")}
              </p>
            ) : (
              <>
                <TripSection
                  state={state}
                  trips={shown.planned}
                  icon="dates"
                  title={t("group.planned")}
                  summary={t("count", { count: shown.planned.length })}
                />
                <TripSection
                  state={state}
                  trips={shown.wanted}
                  icon="wanted"
                  title={t("group.wanted")}
                  summary={t("count", { count: shown.wanted.length })}
                />
                {shown.completed.map(({ year, trips, totals }, i) => (
                  <TripSection
                    key={year ?? ""}
                    state={state}
                    trips={trips}
                    icon="completed"
                    title={
                      year ? t("completedIn", { year }) : t("completedUndated")
                    }
                    summary={t("totals", {
                      distance: format.distance(totals.distance),
                      ascent: format.elevation(totals.ascent),
                      days: t("days", { count: totals.days }),
                    })}
                    defaultOpen={i === 0}
                  />
                ))}
                <TripSection
                  state={state}
                  trips={shown.shared}
                  icon="shared"
                  title={t("sharedWithYou")}
                  summary={t("count", { count: shown.shared.length })}
                />
                <TripSection
                  state={state}
                  trips={shown.drafts}
                  icon="drafts"
                  title={t("group.drafts")}
                  summary={t("draftsSummary", { count: shown.drafts.length })}
                  defaultOpen={draftsOpen}
                  onOpenChange={setDraftsOpen}
                  buttons={
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        actions.remove(shown.drafts.map((trip) => trip.id))
                      }
                    >
                      <Trash2 aria-hidden />
                      {t("deleteDrafts")}
                    </Button>
                  }
                />
              </>
            )}
          </div>
          {selection.active && (
            <SelectionBar
              ids={selection.selected}
              actions={actions}
              onDone={selection.stop}
            />
          )}
        </aside>
      </div>
    </ToastProvider>
  );
}
