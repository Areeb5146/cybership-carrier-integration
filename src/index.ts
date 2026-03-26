export { Address, Package, RateRequest, RateQuote } from "./types";
export { CarrierError, CarrierErrorCode } from "./errors/CarrierError";
export { ICarrier } from "./carriers/base/ICarrier";
export { CarrierRegistry } from "./registry/CarrierRegistry";
export { UpsCarrier } from "./carriers/ups/UpsCarrier";

import { CarrierRegistry } from "./registry/CarrierRegistry";
import { UpsCarrier } from "./carriers/ups/UpsCarrier";

export function createDefaultRegistry(): CarrierRegistry {
  const registry = new CarrierRegistry();
  registry.register(new UpsCarrier());
  return registry;
}
