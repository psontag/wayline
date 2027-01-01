import type { Discarded } from "@wayline/domain";
import type { Db } from "./db";

/** The user's discarded routes, last discarded first. */
export async function listDiscarded(
  db: Db,
  email: string,
): Promise<Discarded[]> {
  const { results } = await db
    .prepare(
      "SELECT data FROM discarded WHERE owner = ? ORDER BY created_at DESC",
    )
    .bind(email)
    .all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as Discarded);
}

export async function addDiscarded(db: Db, email: string, route: Discarded) {
  await db
    .prepare(
      "INSERT OR REPLACE INTO discarded (owner, id, data, created_at) VALUES (?, ?, ?, ?)",
    )
    .bind(email, route.id, JSON.stringify(route), route.createdAt)
    .run();
}

/** Brings a route back. Fine if it is already gone. */
export async function removeDiscarded(db: Db, email: string, id: string) {
  await db
    .prepare("DELETE FROM discarded WHERE owner = ? AND id = ?")
    .bind(email, id)
    .run();
}
