import { CarrierRegistry } from "../../src/registry/CarrierRegistry";
import type { ICarrier } from "../../src/carriers/base/ICarrier";
import type { RateRequest, RateQuote } from "../../src/types";

class FakeCarrier implements ICarrier {
  public readonly name = "ups";
  async getRates(_req: RateRequest): Promise<RateQuote[]> {
    return [];
  }
}

describe("CarrierRegistry", () => {
  it("registers a carrier and retrieves it by name", () => {
    const registry = new CarrierRegistry();
    const carrier = new FakeCarrier();

    registry.register(carrier);

    const retrieved = registry.get("ups");
    expect(retrieved).toBe(carrier);
    expect(retrieved.name).toEqual("ups");
  });

  it("returns all registered carriers via getAll()", () => {
    const registry = new CarrierRegistry();
    const carrier = new FakeCarrier();

    registry.register(carrier);

    const all = registry.getAll();
    expect(all).toHaveLength(1);
    expect(all[0]).toBe(carrier);
  });

  it("throws when getting an unregistered carrier", () => {
    const registry = new CarrierRegistry();

    expect(() => registry.get("fedex")).toThrow(
      'Carrier "fedex" is not registered'
    );
  });
});
