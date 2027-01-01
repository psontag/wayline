import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Button, EmptyState, PanelHeader, useFormat } from "@wayline/ui";
import { Plus, Trash2, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorPanel } from "../../components/ErrorPanel";
import { useTrips } from "../../data/queries";
import { type TripListSearch, validateTripListSearch } from "./search";
import { SelectionBar } from "./SelectionBar";
import { TripFilters } from "./TripFilters";
import { type TripListState, TripSection } from "./TripSection";
import { TripsMap } from "./TripsMap";
import { filterTrips, mapTrips, sectionsFor, tripSections } from "./tripView";
import { useSelection } from "./useSelection";
import { useTripActions } from "./TripActionsProvider";

/** All trips on a map, with a list to filter, select and change them. */
export function TripListPage() {
  const { t } = useTranslation("tripList");
  const format = useFormat();
  const query = useTrips();
  const actions = useTripActions();

  const search = useSearch({ from: "/trips" });
  const navigate = useNavigate({ from: "/trips" });
  const setSearch = (next: TripListSearch) =>
    void navigate({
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
    () => tripSections(filterTrips(trips, { length, q })),
    [trips, length, q],
  );
  const shown = useMemo(() => sectionsFor(found, status), [found, status]);
  const onMap = useMemo(() => mapTrips(shown, draftsOpen), [shown, draftsOpen]);
  const completedTrips = shown.completed.flatMap((year) => year.trips);
  const kept = [...shown.planned, ...shown.wanted, ...completedTrips].map(
    (trip) => trip.id,
  );
  const own = [...kept, ...shown.drafts.map((trip) => trip.id)];

  const selection = useSelection(own);
  const open = onMap.some(({ trip }) => trip.id === search.trip)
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

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative h-2/5 shrink-0 lg:h-auto lg:min-w-0 lg:flex-1">
          <TripsMap
            trips={onMap}
            open={open}
            marked={marked}
            onOpen={(id) => setSearch({ trip: id })}
            onHover={setHovered}
          />
        </div>
        <aside className="flex min-h-0 flex-1 flex-col border-border bg-surface max-lg:border-t lg:w-panel lg:flex-none lg:border-l">
          <div className="flex min-h-0 flex-1 flex-col overflow-auto">
            <PanelHeader
              title={t("title")}
              actions={
                <div className="flex gap-2">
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
                    <Link to="/">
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
                      <Link to="/">{t("empty.action")}</Link>
                    </Button>
                  }
                />
              </div>
            ) : own.length + shown.shared.length === 0 ? (
              <div className="flex flex-col items-start gap-3 p-4">
                <p className="text-sm text-text-muted" role="status">
                  {t("filter.nothing")}
                </p>
                <Button
                  size="sm"
                  onClick={() => {
                    setQ("");
                    setSearch({
                      q: undefined,
                      length: undefined,
                      status: undefined,
                    });
                  }}
                >
                  {t("filter.clear")}
                </Button>
              </div>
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
                  title={t("group.draft")}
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
          {selection.selected.length > 0 && (
            <SelectionBar
              selection={selection}
              // Folded drafts are out of sight.
              all={draftsOpen ? own : kept}
              actions={actions}
            />
          )}
        </aside>
      </div>
    </>
  );
}
