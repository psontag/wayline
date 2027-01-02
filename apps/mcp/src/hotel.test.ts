import { expect, test } from "vitest";
import { sameHotel } from "./hotel";

const hotels = ["Hotel Krone", "Gasthof Rose", "Hotel Rose am Markt"].map(
  (name) => ({ name }),
);

test("finds a hotel whose name has extra words", () => {
  expect(sameHotel(hotels, "Krone Hotel Kehl", "Kehl")?.name).toBe(
    "Hotel Krone",
  );
});

test("prefers the closest name", () => {
  expect(sameHotel(hotels, "Rose am Markt", "Kehl")?.name).toBe(
    "Hotel Rose am Markt",
  );
});

test("does not match on the town or on generic words", () => {
  expect(sameHotel(hotels, "Hotel Adler Kehl", "Kehl")).toBeUndefined();
  expect(
    sameHotel([{ name: "Hotel Kehl" }], "Hotel Adler Kehl", "Kehl"),
  ).toBeUndefined();
});

test("picks none when two fit equally well", () => {
  const two = [{ name: "Hotel Krone" }, { name: "Gasthof Krone" }];
  expect(sameHotel(two, "Krone")).toBeUndefined();
});
