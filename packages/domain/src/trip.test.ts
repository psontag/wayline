import { describe, expect, it } from "vitest";
import type { Trip } from "./schema";
import {
  asksIfRidden,
  isExpiredDraft,
  keepTrip,
  nextTrip,
  parseTrip,
  shortTrip,
  tripGroup,
  tripTitle,
  type TripSummary,
  withStartDate,
} from "./trip";

const today = "2027-01-01";

describe("tripGroup", () => {
  const two = { stageCount: 2 };

  it("goes by the date", () => {
    expect(tripGroup(two)).toBe("wanted");
    expect(tripGroup({ ...two, startDate: "2027-05-01" })).toBe("planned");
    const ridden = { ...two, startDate: "2026-05-01" };
    expect(tripGroup(ridden)).toBe("planned");
    expect(tripGroup({ ...ridden, status: "completed" })).toBe("completed");
  });

  it("keeps drafts out of the planned trips", () => {
    const draft = { ...two, status: "draft" as const, startDate: today };
    expect(tripGroup(draft)).toBe("draft");
  });

  it("asks after the last day", () => {
    const trip = { ...two, startDate: "2026-12-31" };
    expect(asksIfRidden(trip, today)).toBe(false);
    expect(asksIfRidden(trip, "2027-01-02")).toBe(true);
    expect(asksIfRidden({ ...trip, status: "completed" }, "2027-01-02")).toBe(
      false,
    );
    expect(asksIfRidden({ ...trip, status: "draft" }, "2027-01-02")).toBe(
      false,
    );
    expect(asksIfRidden(two, today)).toBe(false);
  });
});

describe("nextTrip", () => {
  const trip = (id: string, over: Partial<TripSummary>): TripSummary => ({
    id,
    name: id,
    kind: "day-loop",
    owner: "me",
    updatedAt: "2027-01-01T10:00:00.000Z",
    stageCount: 1,
    stats: {
      distance: 0,
      ascent: 0,
      descent: 0,
      surface: { paved: 1, gravel: 0, unpaved: 0 },
    },
    via: [],
    preview: [],
    ...over,
  });
  const next = (...trips: TripSummary[]) => nextTrip(trips, today)?.id;

  it("finds trips under way or starting by tomorrow", () => {
    expect(next(trip("a", { startDate: "2026-12-31" }))).toBeUndefined();
    expect(next(trip("a", { startDate: "2026-12-31", stageCount: 2 }))).toBe(
      "a",
    );
    expect(next(trip("a", { startDate: "2027-01-02" }))).toBe("a");
    expect(next(trip("a", { startDate: "2027-01-03" }))).toBeUndefined();
    expect(next(trip("a", {}))).toBeUndefined();
  });

  it("takes kept trips before drafts, and the latest draft", () => {
    const draft = { status: "draft" as const, startDate: today };
    const late = trip("late", {
      ...draft,
      updatedAt: "2027-01-01T11:00:00.000Z",
    });
    expect(next(trip("early", draft), late)).toBe("late");
    expect(next(late, trip("kept", { startDate: "2027-01-02" }))).toBe("kept");
  });
});

describe("isExpiredDraft", () => {
  const draft = {
    status: "draft" as const,
    stageCount: 1,
    updatedAt: "2027-01-01T10:00:00.000Z",
  };
  const at = (date: string) => new Date(`${date}T12:00:00Z`);

  it("keeps a draft for 30 days", () => {
    expect(isExpiredDraft(draft, at("2027-01-31"))).toBe(false);
    expect(isExpiredDraft(draft, at("2027-02-01"))).toBe(true);
  });

  it("keeps a dated draft for a week after its last day", () => {
    const dated = { ...draft, startDate: "2027-06-01" };
    expect(isExpiredDraft(dated, at("2027-06-08"))).toBe(false);
    expect(isExpiredDraft(dated, at("2027-06-09"))).toBe(true);
  });

  it("never expires kept trips", () => {
    const kept = { stageCount: 1, updatedAt: draft.updatedAt };
    expect(isExpiredDraft(kept, at("2030-01-01"))).toBe(false);
  });
});

describe("withStartDate", () => {
  const trip: Trip = parseTrip({
    schemaVersion: 1,
    id: "t",
    name: "T",
    owner: "me",
    createdAt: "2026-10-20T08:00:00.000Z",
    updatedAt: "2026-10-20T08:00:00.000Z",
    kind: "day-loop",
    status: "draft",
    settings: { profile: "touring", kmPerDay: 80, maxAscentPerDay: 1200 },
    stages: [],
  });

  it("completes a trip with a past date", () => {
    const past = withStartDate(trip, "2026-12-31", today);
    expect(past.status).toBe("completed");
    const moved = withStartDate(past, "2027-02-01", today);
    expect(moved).not.toHaveProperty("status");
    expect(moved.startDate).toBe("2027-02-01");
  });

  it("clears the date", () => {
    const cleared = withStartDate(trip, undefined, today);
    expect(cleared).not.toHaveProperty("startDate");
    expect(cleared).not.toHaveProperty("status");
  });

  it("keeps a draft", () => {
    expect(keepTrip(trip)).not.toHaveProperty("status");
    const completed: Trip = { ...trip, status: "completed" };
    expect(keepTrip(completed)).toBe(completed);
  });
});

describe("shortTrip", () => {
  const wuerzburg: [number, number] = [9.931, 49.793];
  const bamberg: [number, number] = [10.887, 49.892];

  it("says when A to B is much shorter than the planned days", () => {
    // About 70 km apart, so about 90 km by bike.
    expect(shortTrip(wuerzburg, bamberg, 3, 70)).toEqual({
      km: 90,
      days: 2,
      kmPerDay: 30,
    });
  });

  it("says nothing when the days fit", () => {
    expect(shortTrip(wuerzburg, bamberg, 2, 60)).toBeUndefined();
    expect(shortTrip(wuerzburg, bamberg, 1, 120)).toBeUndefined();
  });
});

describe("tripTitle", () => {
  it("names one-way trips by start and end", () => {
    expect(tripTitle("Würzburg", "Bamberg")).toBe("Würzburg – Bamberg");
  });

  it("names loops by their start", () => {
    expect(tripTitle("Heidelberg")).toBe("Loop from Heidelberg");
    expect(tripTitle("Heidelberg", "Heidelberg")).toBe("Loop from Heidelberg");
    expect(tripTitle("Heidelberg", undefined, "Wiesloch")).toBe(
      "Loop from Heidelberg via Wiesloch",
    );
  });

  it("names stations by their town", () => {
    expect(tripTitle("Heidelberg Hauptbahnhof")).toBe("Loop from Heidelberg");
    expect(tripTitle("Frankfurt (Main) Hbf", "Lorch (Württ)")).toBe(
      "Frankfurt – Lorch",
    );
    expect(tripTitle("Würzburg Hbf", "Würzburg")).toBe("Loop from Würzburg");
    expect(tripTitle("Garmisch-Partenkirchen")).toBe(
      "Loop from Garmisch-Partenkirchen",
    );
  });
});
