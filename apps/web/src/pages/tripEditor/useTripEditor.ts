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
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { queryKeys, useSaveTrip } from "../../data/queries";
import { type ErrorAction, useErrorText, useFailedText } from "../../errors";
import { useServices } from "../../data/ServicesProvider";
import { today as localToday } from "../../today";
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
  moveVia,
  previewVia,
  type ViaTarget,
  removeVia,
  revertStage,
  type RouteTools,
} from "./routeEdits";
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

/**
 * Edits of a trip with undo and redo. Every edit saves right away.
 * Read-only for trips shared with the user.
 */
export function useTripEditor(trip: Trip, readOnly = false) {
  const { t } = useTranslation("tripEditor");
  const format = useFormat();
  const { routing, lodging, snap } = useServices();
  const save = useSaveTrip();
  const client = useQueryClient();
  const errorText = useErrorText();
  const failedText = useFailedText();
  const [past, setPast] = useState<Trip[]>([]);
  const [future, setFuture] = useState<Trip[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<EditorNote>();

  const canEdit = !readOnly && !busy && !save.isPending;
  const saveState: SaveState =
    save.isPending || busy ? "saving" : save.isError ? "error" : "saved";

  /** Saves a trip. A failed save keeps a note open until it is handled. */
  const send = (next: Trip) =>
    save.mutate(next, {
      onError(error) {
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
      },
    });

  // Edits start from the latest saved trip, so updatedAt always matches.
  // Every edit keeps a draft.
  const commit = (next: Trip, message?: string) => {
    setPast((p) => [...p.slice(-49), trip]);
    setFuture([]);
    send(keepTrip(next));
    if (message) {
      setNote({
        id: Date.now(),
        message,
        action: "undo",
        actionLabel: t("note.undo"),
      });
    }
  };

  const restore = (target: Trip) =>
    send({ ...target, updatedAt: trip.updatedAt });

  const undo = () => {
    const prev = past.at(-1);
    if (!prev || !canEdit) return;
    setPast(past.slice(0, -1));
    setFuture([...future, trip]);
    setNote(undefined);
    restore(prev);
  };

  /** Loads the saved trip again and drops the undo history. */
  const reload = () => {
    setPast([]);
    setFuture([]);
    save.reset();
    void client.invalidateQueries({ queryKey: queryKeys.trip(trip.id) });
  };

  const tools: RouteTools = {
    route: (points: LonLat[]) =>
      routing.route(points, { profile: trip.settings.profile }),
    snap,
  };

  /** Runs an edit that routes, then saves it with a note. */
  // Routing can fail, e.g. when the router is down. Nothing changes then.
  // INTERNAL is a setup problem or a bug, such as route data without
  // routing tiles: trying again won't help.
  const failed = (error: unknown) => {
    // Only a thrown INTERNAL. A plain Error may be a lost tile fetch.
    const broken = isErrorCode(error, "INTERNAL");
    if (broken) console.error(error);
    else console.warn(error);
    setNote({
      id: Date.now(),
      message: t(broken ? "note.routingBroken" : "note.routingFailed"),
    });
  };

  const run = async (edit: () => Promise<Trip>, note: (t: Trip) => string) => {
    if (!canEdit) return;
    setBusy(true);
    try {
      const next = await edit();
      if (next !== trip) commit(next, note(next));
      else {
        setNote({ id: Date.now(), message: t("note.sameRoute") });
      }
    } catch (error) {
      failed(error);
    } finally {
      setBusy(false);
    }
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
      setFuture(future.slice(0, -1));
      setPast([...past, trip]);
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
    takeChoice: (index: number, choice: ChoiceStages) =>
      run(
        () => takeChoice(trip, index, choice, nearestHotel),
        (next) =>
          next.stages[index]?.end.name === trip.stages[index]?.end.name
            ? routeNote(index)(next)
            : stopNote(index, next),
      ),
    toggleTrain(train: Connection) {
      if (canEdit) commit(toggleTrain(trip, train));
    },
    toggleSavedHotel(hotel: Hotel) {
      if (canEdit) commit(toggleSavedHotel(trip, hotel));
    },
    /** The route through a point while it is placed, for a live preview. */
    preview: (index: number, target: ViaTarget, at: LonLat) => {
      const stage = trip.stages[index];
      return stage
        ? previewVia(stage, target, at, tools)
        : Promise.resolve(undefined);
    },
    insertVia: (index: number, leg: number, at: LonLat) =>
      run(() => insertVia(trip, index, leg, at, tools), routeNote(index)),
    moveVia: (index: number, coord: LonLat, at: LonLat) =>
      run(() => moveVia(trip, index, coord, at, tools), routeNote(index)),
    removeVia: (index: number, coord: LonLat) =>
      run(() => removeVia(trip, index, coord, tools), routeNote(index)),
    revert: (index: number) =>
      run(
        () => revertStage(trip, index, tools),
        () => t("note.reverted", { context: dayContext(trip), day: index + 1 }),
      ),
    async moveStop(index: number, place: Place) {
      if (!canEdit) return;
      setBusy(true);
      try {
        const next = await moveStop(trip, index, place, {
          route: (points: LonLat[]) =>
            routing.route(points, { profile: trip.settings.profile }),
          nearestHotel,
        });
        commit(next, stopNote(index, next));
      } catch (error) {
        failed(error);
      } finally {
        setBusy(false);
      }
    },
  };
}

export type TripEditorState = ReturnType<typeof useTripEditor>;
