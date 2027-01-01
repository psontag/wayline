import { useQueryClient } from "@tanstack/react-query";
import { type Trip, type TripSummary, withStartDate } from "@wayline/domain";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { queryKeys, useDeleteTrip, useSaveTrip } from "../../data/queries";
import { useServices } from "../../data/ServicesProvider";
import { exportGpx } from "../../data/gpx";
import { useFailedText } from "../../errors";
import { today as localToday } from "../../today";

type NoteAction = { label: string; onClick: () => void };
type Note = { id: number; message: string; action?: NoteAction };

/**
 * Actions on one or more trips, each with Undo. Deleting hides the trips at
 * once. The real delete runs when the note closes, because a deleted trip
 * loses who it is shared with.
 */
export function useTripActionsState() {
  const { t } = useTranslation("tripList");
  const { trips } = useServices();
  const client = useQueryClient();
  const save = useSaveTrip();
  const remove = useDeleteTrip();
  const failedText = useFailedText();
  const [note, setNote] = useState<Note>();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const pending = useRef<string[]>([]);

  const show = (message: string, action?: NoteAction) =>
    setNote({ id: Date.now(), message, ...(action && { action }) });

  const undoAction = (onClick: () => void): NoteAction => ({
    label: t("note.undo"),
    onClick,
  });

  const unhide = (ids: string[]) =>
    setHidden((old) => new Set([...old].filter((id) => !ids.includes(id))));

  const flush = async () => {
    const ids = pending.current;
    pending.current = [];
    const results = await Promise.allSettled(
      ids.map((id) => remove.mutateAsync(id)),
    );
    const failed = ids.filter((_, i) => results[i]?.status === "rejected");
    const reason = results.find((r) => r.status === "rejected")?.reason;
    if (!failed.length) return;
    unhide(failed);
    show(failedText(t("note.deleteFailed", { count: failed.length }), reason));
  };

  /** Runs jobs on trips one by one. */
  const run = async (
    jobs: (() => Promise<unknown>)[],
    failedKey: "note.changeFailed" | "note.exportFailed" = "note.changeFailed",
  ) => {
    setBusy(true);
    let error: unknown;
    let failed = 0;
    for (const job of jobs) {
      try {
        await job();
      } catch (e) {
        error = e;
        failed++;
      }
    }
    setBusy(false);
    if (failed) {
      show(failedText(t(failedKey, { count: failed }), error));
    }
    return failed === 0;
  };

  const load = (id: string) =>
    client.fetchQuery({
      queryKey: queryKeys.trip(id),
      queryFn: () => trips.get(id),
      staleTime: 0,
    });

  const change = async (
    ids: string[],
    edit: (trip: Trip) => Trip,
    message: string,
  ) => {
    if (busy) return;
    const changes: { before: Trip; after: Trip }[] = [];
    const undo = () =>
      void run(
        changes.map(
          ({ before, after }) =>
            () =>
              save.mutateAsync({ ...before, updatedAt: after.updatedAt }),
        ),
      );
    const ok = await run(
      ids.map((id) => async () => {
        const before = await load(id);
        const after = await save.mutateAsync(edit(before));
        changes.push({ before, after });
      }),
    );
    if (ok) show(message, undoAction(undo));
  };

  return {
    busy,
    hidden,
    note,
    /** Called when the note closes by itself, by its button or by Undo. */
    closeNote() {
      setNote(undefined);
      void flush();
    },
    complete: (ids: string[]) =>
      change(
        ids,
        (trip) => ({ ...trip, status: "completed" }),
        t("note.completed", { count: ids.length }),
      ),
    /** Removes the date. */
    want: (ids: string[]) =>
      change(
        ids,
        (trip) => withStartDate(trip, undefined, localToday()),
        t("note.wanted", { count: ids.length }),
      ),
    keep: (trip: TripSummary) =>
      change(
        [trip.id],
        (old) => withStartDate(old, old.startDate, localToday()),
        t(trip.startDate ? "note.keptPlanned" : "note.keptWanted"),
      ),
    setDate: (id: string, date: string) =>
      change(
        [id],
        (trip) => withStartDate(trip, date, localToday()),
        t("note.dateSet"),
      ),
    remove(ids: string[]) {
      // The note of an earlier delete goes away, so that one is final.
      void flush();
      pending.current = ids;
      setHidden((old) => new Set([...old, ...ids]));
      show(
        t("note.deleted", { count: ids.length }),
        undoAction(() => {
          pending.current = [];
          unhide(ids);
        }),
      );
    },
    async exportGpx(ids: string[]) {
      const loaded: Trip[] = [];
      const ok = await run(
        ids.map((id) => async () => loaded.push(await load(id))),
        "note.exportFailed",
      );
      if (!ok) return;
      await exportGpx(loaded, (retry) =>
        show(t("note.gpxReady", { count: ids.length }), {
          label: t("note.share"),
          onClick: retry,
        }),
      );
    },
  };
}

export type TripActionsState = ReturnType<typeof useTripActionsState>;
