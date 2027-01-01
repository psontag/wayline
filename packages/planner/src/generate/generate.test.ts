import {
  decodeLine,
  type GenerateRequest,
  type Proposal,
} from "@wayline/domain";
import { MockNetworkSource } from "@wayline/providers";
import { readMockFile } from "@wayline/providers/testing";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { loadPlanner, type Planner } from "./generate";
import { linePoints, loopsBack } from "./loops";

// Frozen, so time limits never stop the search and results do not depend on
// the speed of the machine. Try limits still end it.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});

const bamberg = {
  name: "Bamberg",
  kind: "station" as const,
  coord: [10.89973, 49.90064] as [number, number],
};

const oneWay: GenerateRequest = {
  kind: "one-way",
  startStation: bamberg,
  days: 4,
  kmPerDay: 80,
  maxAscentPerDay: 1400,
  profile: "touring",
  hotelBudget: "mid",
  startTime: "09:00",
};

const loop: GenerateRequest = {
  ...oneWay,
  kind: "multi-day-loop",
  days: 3,
  kmPerDay: 70,
};

let planner: Planner;
beforeAll(async () => {
  planner = await loadPlanner(new MockNetworkSource(readMockFile));
});

function describeProposal(p: Proposal): string {
  const km = (m: number) => Math.round(m / 1000);
  const total = p.trip.stages.reduce((s, x) => s + x.stats.distance, 0);
  const lines = [
    `${p.trip.name}: ${km(total)} km, score ${p.score}, via ${p.via.join(", ")}`,
  ];
  for (const [i, s] of p.trip.stages.entries()) {
    const alt = s.end.alternatives.map((a) => a.name).join(", ");
    lines.push(
      `  Day ${i + 1}: ${s.start.name} → ${s.end.name}, ${km(s.stats.distance)} km, ${s.stats.ascent} m` +
        (s.hotel ? `, hotel ${s.hotel.name}` : "") +
        (alt ? ` (alternatives: ${alt})` : ""),
    );
  }
  return lines.join("\n");
}

function checkTrip(p: Proposal, request: GenerateRequest) {
  const { stages } = p.trip;
  expect(stages).toHaveLength(request.days);
  expect(stages[0]?.start.name).toBe("Bamberg");
  expect(p.via.length).toBeGreaterThan(0);
  expect(p.via).not.toContain("Bamberg");
  for (const [i, s] of stages.entries()) {
    const km = s.stats.distance / 1000;
    expect(km).toBeGreaterThan(0.4 * request.kmPerDay);
    expect(km).toBeLessThan(1.6 * request.kmPerDay);
    expect(s.stats.ascent).toBeLessThanOrEqual(request.maxAscentPerDay);
    if (i < stages.length - 1) {
      expect(s.hotel).toBeDefined();
      expect(stages[i + 1]?.start.coord).toEqual(s.end.coord);
    }
  }
  const total = stages.reduce((sum, s) => sum + s.stats.distance, 0) / 1000;
  const target = request.days * request.kmPerDay;
  // The search allows 12 %. Links to stations and towns add a little.
  expect(Math.abs(total - target)).toBeLessThan(0.15 * target);
}

describe("Planner on the Oberfranken network", () => {
  it("proposes one-way trips", async () => {
    const seen: Proposal[] = [];
    const t = performance.now();
    const result = await planner.generate(oneWay, {
      onProposal: (p) => seen.push(p),
    });
    console.log(`one-way: ${Math.round(performance.now() - t)} ms`);
    if (!result.ok) throw new Error(result.failedLimit);
    expect(result.proposals.length).toBeGreaterThanOrEqual(2);
    expect(seen).toHaveLength(result.proposals.length);
    for (const p of result.proposals) {
      console.log(describeProposal(p));
      // The fill and signed routes may widen the km per day.
      if (p.flavour) checkTrip(p, oneWay);
      expect(p.trip.stages.at(-1)?.end.kind).toBe("station");
      expect(p.routeNames.length).toBeGreaterThan(0);
    }
    const ends = new Set(
      result.proposals.map((p) => p.trip.stages.at(-1)?.end.name),
    );
    expect(ends.size).toBeGreaterThan(1);
  });

  it("starts and ends at the places themselves with exactEnds", async () => {
    // Near Bamberg station, which a plain request would start at.
    const start = {
      name: "Bamberg Hain",
      kind: "town" as const,
      coord: [10.8916, 49.8925] as [number, number],
    };
    const end = {
      name: "Coburg",
      kind: "town" as const,
      coord: [10.9645, 50.2582] as [number, number],
    };
    const request: GenerateRequest = {
      ...oneWay,
      startStation: start,
      endStation: end,
      days: 1,
      kmPerDay: 60,
      maxProposals: 2,
    };
    const plain = await planner.generate(request);
    const exact = await planner.generate({ ...request, exactEnds: true });
    if (!plain.ok || !exact.ok) throw new Error("no proposals");
    expect(plain.proposals[0]?.trip.stages[0]?.start.coord).not.toEqual(
      start.coord,
    );
    for (const p of exact.proposals) {
      const day = p.trip.stages[0];
      expect(day?.start.coord).toEqual(start.coord);
      expect(day?.end.coord).toEqual(end.coord);
    }
  });

  it("starts and ends at the door with an address", async () => {
    const home = {
      name: "Home",
      kind: "custom" as const,
      coord: [10.8916, 49.8925] as [number, number],
    };
    const day = { ...oneWay, startStation: home, days: 1, kmPerDay: 60 };
    const ride = await planner.generate(day);
    const round = await planner.generate({ ...day, kind: "day-loop" });
    if (!ride.ok || !round.ok) throw new Error("no proposals");
    for (const p of ride.proposals) {
      const stage = p.trip.stages[0];
      expect(p.homeward ? stage?.end : stage?.start).toMatchObject(home);
      expect((p.homeward ? stage?.start : stage?.end)?.kind).toBe("station");
    }
    for (const p of round.proposals) {
      expect(p.trip.stages[0]?.start).toMatchObject(home);
      expect(p.trip.stages[0]?.end).toMatchObject(home);
    }
  });

  it("plans one day to towns with the next stop in reach", async () => {
    const start = {
      name: "Bamberg Hain",
      kind: "town" as const,
      coord: [10.8916, 49.8925] as [number, number],
    };
    const coburg = {
      name: "Coburg",
      kind: "town" as const,
      coord: [10.9645, 50.2582] as [number, number],
    };
    const result = await planner.generate({
      ...oneWay,
      startStation: start,
      exactEnds: true,
      days: 1,
      kmPerDay: 50,
      nextStop: { place: coburg, maxKm: 60 },
    });
    if (!result.ok) throw new Error(result.failedLimit);
    expect(result.proposals.length).toBeGreaterThanOrEqual(3);
    for (const p of result.proposals) {
      const [day, on] = p.trip.stages;
      expect(day?.start.coord).toEqual(start.coord);
      expect(on?.start.name).toBe(day?.end.name);
      expect(on?.end.name).toBe("Coburg");
      expect((on?.stats.distance ?? Infinity) / 1000).toBeLessThan(70);
    }
    const ends = new Set(
      result.proposals.map((p) => p.trip.stages[0]?.end.name),
    );
    expect(ends.size).toBeGreaterThan(1);
    const km = result.proposals.map(
      (p) => (p.trip.stages[0]?.stats.distance ?? 0) / 1000,
    );
    expect(Math.max(...km) - Math.min(...km)).toBeGreaterThan(10);
  });

  // Bamberg to Coburg is about 45 km, so 210 km need detours.
  it("ends at the requested station, without filler loops", async () => {
    const request: GenerateRequest = {
      ...oneWay,
      endStation: {
        name: "Coburg",
        kind: "station",
        coord: [10.95751, 50.26276],
      },
      days: 3,
      kmPerDay: 70,
      maxAscentPerDay: 900,
    };
    const result = await planner.generate(request);
    if (!result.ok) throw new Error(result.failedLimit);
    expect(result.proposals.length).toBeGreaterThanOrEqual(2);
    // The way by bike, for the "fewer days" hint.
    expect(result.directKm).toBeGreaterThan(40);
    expect(result.directKm).toBeLessThan(80);
    for (const p of result.proposals) {
      console.log(describeProposal(p));
      // The fill may widen the km per day.
      if (p.flavour) checkTrip(p, request);
      expect(p.trip.stages.at(-1)?.end.name).toBe("Coburg");
      const days = p.trip.stages.map((s) =>
        linePoints(s.legs.flatMap((leg) => decodeLine(leg.geometry))),
      );
      expect(loopsBack(days)).toBe(false);
    }
  });

  it("proposes multi-day loops", async () => {
    const t = performance.now();
    const result = await planner.generate(loop);
    console.log(`loop: ${Math.round(performance.now() - t)} ms`);
    if (!result.ok) throw new Error(result.failedLimit);
    expect(result.proposals.length).toBeGreaterThanOrEqual(2);
    for (const p of result.proposals) {
      console.log(describeProposal(p));
      // Fill proposals may leave the inputs, and have tags that say so.
      if (p.flavour) checkTrip(p, loop);
      expect(p.trip.stages.at(-1)?.end.name).toBe("Bamberg");
    }
  });

  it("stops at maxProposals", async () => {
    const result = await planner.generate({ ...oneWay, maxProposals: 2 });
    if (!result.ok) throw new Error(result.failedLimit);
    expect(result.proposals).toHaveLength(2);
  });

  it("reports progress", async () => {
    const phases: string[] = [];
    await planner.generate(loop, { onProgress: (p) => phases.push(p.phase) });
    expect([...new Set(phases)]).toEqual(["searching", "routing"]);
  });

  it("fails with the limit that does not fit", async () => {
    const tooFar = await planner.generate({
      ...oneWay,
      days: 14,
      kmPerDay: 150,
    });
    expect(tooFar).toEqual({ ok: false, failedLimit: "days" });

    const tooSteep = await planner.generate({ ...loop, maxAscentPerDay: 100 });
    expect(tooSteep).toEqual({ ok: false, failedLimit: "maxAscentPerDay" });

    const nowhere = await planner.generate({
      ...oneWay,
      startStation: { ...bamberg, coord: [8, 48] },
    });
    expect(nowhere).toEqual({ ok: false, failedLimit: "area" });
  });

  it("stops when aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      planner.generate(oneWay, { signal: controller.signal }),
    ).rejects.toThrow("Aborted");
  });
});
