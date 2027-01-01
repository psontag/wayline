import { expect, it } from "vitest";
import { createEditQueue } from "./editQueue";

const wait = () => new Promise((resolve) => setTimeout(resolve));

it("runs one job at a time, in order", async () => {
  const { add } = createEditQueue();
  const log: string[] = [];
  const job = (name: string) => async () => {
    log.push(`${name} starts`);
    await wait();
    log.push(`${name} ends`);
    return true;
  };
  void add(job("a"));
  await add(job("b"));
  expect(log).toEqual(["a starts", "a ends", "b starts", "b ends"]);
});

it("drops the jobs behind a failed one, not later ones", async () => {
  const { add } = createEditQueue();
  const log: string[] = [];
  const job = (name: string, ok: boolean) => async () => {
    await wait();
    log.push(name);
    return ok;
  };
  void add(job("a", true));
  void add(job("fails", false));
  await add(job("dropped", true));
  await add(() => Promise.reject(new Error("also fails")));
  await add(job("later", true));
  expect(log).toEqual(["a", "fails", "later"]);
});
