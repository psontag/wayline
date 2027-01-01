import { Discarded } from "@wayline/domain";
import { type ApiClient, createApiClient, readJson } from "./apiClient";
import { indexedDbOrMemory, type KeyValue } from "./LocalTripStore";

/** Proposals the user doesn't want to see again. */
export type DiscardStore = {
  /** Last discarded first. */
  list(): Promise<Discarded[]>;
  add(route: Discarded): Promise<void>;
  /** Brings a route back. */
  remove(id: string): Promise<void>;
};

/** Discarded routes in D1 through the Worker API. */
export class ApiDiscardStore implements DiscardStore {
  constructor(private client: ApiClient = createApiClient()) {}

  async list() {
    const res = await this.client.api.discarded.$get();
    return Discarded.array().parse(await readJson(res));
  }

  async add(route: Discarded) {
    const res = await this.client.api.discarded[":id"].$put({
      param: { id: route.id },
      json: route,
    });
    await readJson(res);
  }

  async remove(id: string) {
    await readJson(
      await this.client.api.discarded[":id"].$delete({ param: { id } }),
    );
  }
}

const PREFIX = "discarded:";

/** Discarded routes in browser storage. */
export class LocalDiscardStore implements DiscardStore {
  private storage?: Promise<KeyValue>;

  constructor(storage?: KeyValue) {
    if (storage) this.storage = Promise.resolve(storage);
  }

  async list() {
    const kv = await this.kv();
    const keys = (await kv.keys()).filter((k) => k.startsWith(PREFIX));
    const routes = await Promise.all(keys.map((k) => kv.get(k)));
    return Discarded.array()
      .parse(routes)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async add(route: Discarded) {
    await (await this.kv()).set(PREFIX + route.id, route);
  }

  async remove(id: string) {
    await (await this.kv()).del(PREFIX + id);
  }

  private kv() {
    this.storage ??= indexedDbOrMemory();
    return this.storage;
  }
}
