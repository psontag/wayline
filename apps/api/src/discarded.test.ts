import type { Discarded } from "@wayline/domain";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "./app";
import type { Db } from "./db";
import { openTestDb } from "./testDb";

let db: Db;
let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ db, dispose } = await openTestDb());
});

afterAll(() => dispose());

const anna = "anna@example.com";
const ben = "ben@example.com";

function call(method: string, path: string, user?: string, body?: unknown) {
  return app.request(
    path,
    {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    { DB: db, DEV_USER_EMAIL: user },
  );
}

const route = (id: string, day = 1): Discarded => ({
  id,
  name: `Via ${id}`,
  via: ["Baunach"],
  distance: 62_000,
  line: "_p~iF~ps|U_ulLnnqC",
  createdAt: `2027-01-0${day}T10:00:00.000Z`,
});

describe("/api/discarded", () => {
  it("keeps each user's discarded routes, newest first", async () => {
    for (const r of [route("a", 1), route("b", 2)]) {
      const res = await call("PUT", `/api/discarded/${r.id}`, anna, r);
      expect(res.status).toBe(204);
    }
    const mine = await call("GET", "/api/discarded", anna);
    expect(await mine.json()).toEqual([route("b", 2), route("a", 1)]);
    const other = await call("GET", "/api/discarded", ben);
    expect(await other.json()).toEqual([]);
  });

  it("brings back only the user's own routes", async () => {
    await call("DELETE", "/api/discarded/a", ben);
    const before = await call("GET", "/api/discarded", anna);
    expect(await before.json()).toHaveLength(2);
    for (let i = 0; i < 2; i++) {
      const res = await call("DELETE", "/api/discarded/a", anna);
      expect(res.status).toBe(204);
    }
    const after = await call("GET", "/api/discarded", anna);
    expect(await after.json()).toEqual([route("b", 2)]);
  });

  it("needs a login and a matching body", async () => {
    expect((await call("GET", "/api/discarded")).status).toBe(401);
    const wrong = await call("PUT", "/api/discarded/x", anna, route("y"));
    expect(wrong.status).toBe(400);
    const empty = await call("PUT", "/api/discarded/x", anna, {});
    expect(empty.status).toBe(400);
  });
});
