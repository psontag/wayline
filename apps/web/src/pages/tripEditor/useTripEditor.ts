import {
  type Connection,
  type Hotel,
  isErrorCode,
  keepTrip,
  type LonLat,
  type Place,
  reverseTrip,
  type Trip,
  withStartDate,
} from "@wayline/domain";
import type { HotelOption } from "@wayline/providers";
import { type SaveState, useFormat } from "@wayline/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { queryKeys, useSaveTrip } from "../../data/queries";
import { type ErrorAction, useErrorText, useFailedText } from "../../errors";
import { useServices } from "../../data/ServicesProvider";
import type { UndoHistory } from "../../data/UndoStore";
import { today as localToday } from "../../today";
import { createEditQueue } from "./editQueue";
import {
  type ChoiceStages,
  type HotelFn,
  moveStop,
  setHotel,
  takeChoice,
  toggleSavedHotel,
  toggleTrain,
} from "./edits";
import {
  insertVia,
  legNow,
  moveVia,
  type NewVia,
  type PreviewOptions,
  previewVia,
  type ViaTarget,
  removeVia,
  revertStage,
  viaNow,
} from "./routeEdits";
import type { RouteTools } from "./routeThrough";
import { dayContext, withRideStart } from "./stageWeather";

/** Message after an edit or a failed save, with an optional action. */
export type EditorNote = {
  id: number;
  message: string;
  action?: "undo" | Exclude<ErrorAction, "back">;
  actionLabel?: string;
  /** Stays open until closed. */
  sticky?: boolean;
};

export function toHotel({
  osmId,
  name,
  coord,
  stars,
  website,
}: Pick<HotelOption, "osmId" | "name" | "coord" | "stars" | "website">) {
  const hotel: Hotel = { osmId, name, coord };
  if (stars) hotel.stars = stars;
  if (website) hotel.website = website;
  return hotel;
}

const noHistory: UndoHistory = { past: [], future: [] };

/**
 * Edits of a trip with undo and redo. Every edit saves right away.
 * Read-only for trips shared with the user.
 */
export function useTripEditor(trip: Trip, readOnly = false) {
  const { t } = useTranslation("tripEditor");
  const format = useFormat();
  const { routing, lodging, snap, undo: undoStore } = useServices();
  const save = useSaveTrip();
  const client = useQueryClient();
  const errorText = useErrorText();
  const failedText = useFailedText();
  const [{ past, future }, showHistory] = useState(noHistory);
  // Queued edits need the latest history, not the one they started with.
  const history = useRef(noHistory);
  const setHistory = useCallback((next: UndoHistory) => {
    history.current = next;
    showHistory(next);
  }, []);
  const [note, setNote] = useState<EditorNote>();
  const [queue] = useState(createEditQueue);
  // Edits that run or wait.
  const [waiting, setWaiting] = useState(0);
  // The latest saved trip. Edits start from it, so updatedAt always matches.
  const head = useRef(trip);
  useEffect(() => {
    // Right after a save, the trip can still be the one before it.
    if (waiting || trip.updatedAt < head.current.updatedAt) return;
    const changedElsewhere = trip.updatedAt > head.current.updatedAt;
    head.current = trip;
    // Undo would throw away the changes made elsewhere.
    if (changedElsewhere) setHistory(noHistory);
  }, [trip, waiting, setHistory]);

  // The history from before a reload.
  useEffect(() => {
    if (readOnly) return;
    const opened = head.current;
    undoStore.get(opened).then(
      (stored) => {
        const untouched =
          history.current === noHistory &&
          head.current.updatedAt === opened.updatedAt;
        if (stored && untouched) setHistory(stored);
      },
      // Without it, undo starts empty.
      (error: unknown) => console.warn(error),
    );
  }, [undoStore, readOnly, setHistory]);

  const canEdit = !readOnly && !waiting;
  const saveState: SaveState = waiting
    ? "saving"
    : save.isError
      ? "error"
      : "saved";

  /** Queues a job. Resolves when it is done. */
  const enqueue = (job: () => Promise<boolean>) => {
    setWaiting((n) => n + 1);
    return queue.add(job).finally(() => setWaiting((n) => n - 1));
  };

  /** Saves a trip. A failed save keeps a note open until it is handled. */
  const store = async (next: Trip): Promise<boolean> => {
    try {
      head.current = await save.mutateAsync(next);
      await undoStore
        .set(head.current, history.current)
        .catch((error: unknown) => console.warn(error));
      return true;
    } catch (error) {
      const text = errorText(error);
      setNote({
        id: Date.now(),
        message:
          text.kind === "CONFLICT"
            ? `${text.title}. ${text.text}`
            : failedText(t("note.saveFailed"), error, true),
        action: text.action === "back" ? "retry" : text.action,
        actionLabel: text.actionLabel,
        sticky: true,
      });
      return false;
    }
  };

  const send = (next: Trip) => void enqueue(() => store(next));

  /** Notes an edit for undo, before it is saved. */
  const record = (before: Trip, message?: string) => {
    setHistory({
      past: [...history.current.past.slice(-49), before],
      future: [],
    });
    if (message) {
      setNote({
        id: Date.now(),
        message,
        action: "undo",
        actionLabel: t("note.undo"),
      });
    }
  };

  // Every edit keeps a draft.
  const commit = (next: Trip, message?: string) => {
    record(trip, message);
    send(keepTrip(next));
  };

  const restore = (target: Trip) =>
    send({ ...target, updatedAt: trip.updatedAt });

  const undo = () => {
    const prev = past.at(-1);
    if (!prev || !canEdit) return;
    setHistory({ past: past.slice(0, -1), future: [...future, trip] });
    setNote(undefined);
    restore(prev);
  };

  /** Loads the saved trip again and drops the undo history. */
  const reload = () => {
    setHistory(noHistory);
    save.reset();
    void client.invalidateQueries({ queryKey: queryKeys.trip(trip.id) });
  };

  const toolsFor = (signal?: AbortSignal): RouteTools => ({
    route: (points: LonLat[]) =>
      routing.route(points, {
        profile: trip.settings.profile,
        ...(signal && { signal }),
      }),
    snap,
  });
  const tools = toolsFor();

  // Routing can fail, e.g. when the router is down. Nothing changes then.
  // INTERNAL is a setup problem or a bug, such as route data without
  // routing tiles: trying again won't help. NO_ROUTE needs another place.
  const failed = (error: unknown) => {
    // Only a thrown INTERNAL. A plain Error may be a lost tile fetch.
    const broken = isErrorCode(error, "INTERNAL");
    if (broken) console.error(error);
    else console.warn(error);
    const message = broken
      ? t("note.routingBroken")
      : isErrorCode(error, "NO_ROUTE")
        ? t("note.noRoute")
        : t("note.routingFailed");
    setNote({ id: Date.now(), message });
  };

  /**
   * Runs an edit that routes, then saves it with a note. While another edit
   * runs, it waits and then starts from the result.
   */
  const run = async (
    edit: (trip: Trip) => Promise<Trip>,
    note: (t: Trip) => string,
  ) => {
    if (readOnly) return;
    await enqueue(async () => {
      const before = head.current;
      let next: Trip;
      try {
        next = await edit(before);
      } catch (error) {
        failed(error);
        return true;
      }
      if (next === before) {
        setNote({ id: Date.now(), message: t("note.sameRoute") });
        return true;
      }
      record(before, note(next));
      return store(keepTrip(next));
    });
  };

  const nearestHotel: HotelFn = async (coord) => {
    const [nearest] = await lodging.hotelsNear(coord, {
      limit: 1,
      budget: trip.settings.hotelBudget,
    });
    return nearest && toHotel(nearest);
  };

  /** Note after a stop moved. */
  const stopNote = (index: number, next: Trip) => {
    const place = next.stages[index]?.end.name ?? "";
    const after = next.stages[index + 1];
    return after
      ? t("note.nextStage", {
          day: index + 2,
          place,
          distance: format.distance(after.stats.distance),
        })
      : t("note.lastStage", {
          context: dayContext(next),
          day: index + 1,
          place,
        });
  };

  /** Note after a route change of one stage. */
  const routeNote = (index: number) => (next: Trip) =>
    t("note.routeChanged", {
      context: dayContext(next),
      day: index + 1,
      distance: format.distance(next.stages[index]?.stats.distance ?? 0),
    });

  return {
    readOnly,
    canEdit,
    saveState,
    note,
    clearNote: () => setNote(undefined),
    /** Runs the action of the note. */
    noteAction() {
      setNote(undefined);
      switch (note?.action) {
        case "undo":
          return undo();
        case "retry":
          if (save.variables) send(save.variables);
          return;
        case "reload":
          return reload();
        case "login":
          return location.reload();
      }
    },
    canUndo: canEdit && past.length > 0,
    canRedo: canEdit && future.length > 0,
    undo,
    redo() {
      const next = future.at(-1);
      if (!next || !canEdit) return;
      setHistory({ past: [...past, trip], future: future.slice(0, -1) });
      restore(next);
    },
    rename(name: string) {
      if (canEdit) commit({ ...trip, name });
    },
    setStartDate(startDate: string, message?: string) {
      if (canEdit)
        commit(withStartDate(trip, startDate, localToday()), message);
    },
    /** Keeps a draft as it is. */
    keep() {
      if (canEdit && trip.status === "draft") commit(trip);
    },
    /** Answer once the dates are over. No gives the trip no date again. */
    answerRidden(ridden: boolean) {
      if (!canEdit) return;
      if (ridden) commit({ ...trip, status: "completed" }, t("note.completed"));
      else
        commit(withStartDate(trip, undefined, localToday()), t("note.wanted"));
    },
    /** Rides the whole trip the other way round, with its headwind share. */
    reverse(headwind?: number) {
      if (!canEdit) return;
      const next = reverseTrip(trip);
      commit(
        trip.stages.length === 1 && headwind !== undefined
          ? { ...next, plannedWind: { headwind } }
          : next,
        t("note.reversed"),
      );
    },
    /** Keeps the direction with the headwind it has now. */
    keepDirection(headwind: number) {
      if (canEdit) commit({ ...trip, plannedWind: { headwind, kept: true } });
    },
    /** Start time of the trip, "HH:MM". The trains follow it. */
    setStartTime(startTime: string) {
      if (!canEdit) return;
      const { rideStarts, ...settings } = trip.settings;
      commit(
        {
          ...trip,
          settings: {
            ...settings,
            startTime,
            ...(rideStarts && { rideStarts: [null, ...rideStarts.slice(1)] }),
          },
        },
        t("note.startMoved", { time: startTime }),
      );
    },
    /** Start of the ride window of a stage, "HH:MM". */
    setRideStart(index: number, start: string) {
      if (!canEdit) return;
      const settings = withRideStart(
        trip.settings,
        index,
        start,
        trip.stages.length,
      );
      commit({ ...trip, settings });
    },
    setHotel(index: number, hotel: Hotel) {
      if (canEdit) commit(setHotel(trip, index, hotel));
    },
    /** Rides the stage another way, e.g. one of its other ways. */
    /** Takes a stop or way choice as it was previewed. */
    async takeChoice(index: number, choice: ChoiceStages) {
      // The choice was made for the trip as it is now.
      if (!canEdit) return;
      await run(
        (trip) => takeChoice(trip, index, choice, nearestHotel),
        (next) =>
          next.stages[index]?.end.name === trip.stages[index]?.end.name
            ? routeNote(index)(next)
            : stopNote(index, next),
      );
    },
    toggleTrain(train: Connection) {
      if (canEdit) commit(toggleTrain(trip, train));
    },
    toggleSavedHotel(hotel: Hotel) {
      if (canEdit) commit(toggleSavedHotel(trip, hotel));
    },
    /** The route through a point while it is placed, for a live preview. */
    preview: (
      index: number,
      target: ViaTarget,
      at: LonLat,
      options: PreviewOptions,
    ) => {
      const stage = trip.stages[index];
      return stage
        ? previewVia(stage, target, at, toolsFor(options.signal), options)
        : Promise.resolve(undefined);
    },
    // The leg and the via point are the ones on screen. By the time the edit
    // runs, an edit before it may have changed them.
    insertVia: (index: number, target: NewVia, at: LonLat) =>
      run(
        (now) =>
          insertVia(
            now,
            index,
            legNow(trip.stages[index], now.stages[index], target),
            at,
            tools,
          ),
        routeNote(index),
      ),
    moveVia: (index: number, coord: LonLat, at: LonLat) =>
      run(
        (now) =>
          moveVia(
            now,
            index,
            viaNow(trip.stages[index], now.stages[index], coord),
            at,
            tools,
          ),
        routeNote(index),
      ),
    removeVia: (index: number, coord: LonLat) =>
      run(
        (now) =>
          removeVia(
            now,
            index,
            viaNow(trip.stages[index], now.stages[index], coord),
            tools,
          ),
        routeNote(index),
      ),
    revert: (index: number) =>
      run(
        (now) => revertStage(now, index, tools),
        () => t("note.reverted", { context: dayContext(trip), day: index + 1 }),
      ),
    moveStop: (index: number, place: Place) =>
      run(
        (now) =>
          moveStop(now, index, place, { route: tools.route, nearestHotel }),
        (next) => stopNote(index, next),
      ),
  };
}

export type TripEditorState = ReturnType<typeof useTripEditor>;
