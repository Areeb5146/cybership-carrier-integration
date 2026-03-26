import type { RateRequest, RateQuote } from "../../types";

export interface ICarrier {
  readonly name: string;

  getRates(req: RateRequest): Promise<RateQuote[]>;

  // TODO:
  // purchaseLabel(req: LabelRequest): Promise<Label>
  // trackShipment(trackingNumber: string): Promise<TrackingEvent[]>
  // validateAddress(address: Address): Promise<AddressValidationResult>
}
