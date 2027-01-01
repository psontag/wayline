import type { Address, AddressProvider } from "../types";

/** Finds any text, always at the same place in Bamberg. */
export class FakeAddresses implements AddressProvider {
  search(text: string): Promise<Address[]> {
    return Promise.resolve([
      { name: text, town: "96047 Bamberg", coord: [10.8916, 49.8925] },
    ]);
  }
}
